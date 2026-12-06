import { lstat, opendir, realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
import { mapWithConcurrency } from '../../shared/concurrency/map-with-concurrency'
import { errorMessage } from '../../shared/errors/error-message'
import type {
  NestedSourceControlDiffRequest,
  NestedSourceControlRepository,
  NestedSourceControlSnapshot
} from '../../shared/folder-workspaces/nested-source-control'
import { gitExecFileAsync } from '../git/command-runner/git-exec-file'
import {
  gitOptionalLocksDisabledEnv,
  offlineGitEnv
} from '../git/command-runner/git-environment/git-process-env'
import { parsePorcelainV1Records } from '../git/source-control/status/porcelain-v1-records'
import { isIgnoredNestedRepoDirectory } from './nested-repo-scan-rules'

const MAX_DEPTH = 4
const MAX_REPOS = 150
const MAX_ENTRIES = 4096
const CACHE_MS = 15_000
const CACHE_ROOTS = 8
const SNAPSHOT_BYTES = 2 * 1024 * 1024

type Candidate = { path: string; canonical: string }
type Snapshot = NestedSourceControlSnapshot & { candidates: Map<string, Candidate> }
const cached = new Map<string, { expires: number; snapshot: Snapshot }>()
const inFlight = new Map<string, Promise<Snapshot>>()

function contained(root: string, target: string): boolean {
  const rel = relative(root, target)
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

async function hasMarker(folder: string): Promise<boolean> {
  try {
    await lstat(join(folder, '.git'))
    return true
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return false
    }
    throw error
  }
}

function errorRow(path: string, error: unknown): NestedSourceControlRepository {
  return { path, changes: [], error: errorMessage(error).slice(0, 500) }
}

export async function discoverNestedSourceControlRepositories(root: string, signal: AbortSignal) {
  const candidates = new Map<string, Candidate>()
  const errors: NestedSourceControlRepository[] = []
  const seen = new Set([root])
  const queue: { canonical: string; segments: string[] }[] = [{ canonical: root, segments: [] }]
  let visited = 0
  let truncated = false

  scan: for (const { canonical, segments } of queue) {
    try {
      for await (const entry of await opendir(canonical)) {
        if (
          signal.aborted ||
          ++visited > MAX_ENTRIES ||
          candidates.size + errors.length >= MAX_REPOS
        ) {
          truncated = true
          break scan
        }
        if (!entry.isDirectory() && !entry.isSymbolicLink()) {
          continue
        }
        const child = [...segments, entry.name]
        if (isIgnoredNestedRepoDirectory(entry.name, child, [])) {
          continue
        }
        const path = child.join('/')
        try {
          const target = await realpath(join(canonical, entry.name))
          if (seen.has(target) || (entry.isSymbolicLink() && !(await stat(target)).isDirectory())) {
            continue
          }
          seen.add(target)
          if (await hasMarker(target)) {
            candidates.set(path, { path, canonical: target })
          } else if (child.length < MAX_DEPTH && contained(root, target)) {
            queue.push({ canonical: target, segments: child })
          }
        } catch (error) {
          errors.push(errorRow(path, error))
        }
      }
    } catch (error) {
      if (segments.length === 0) {
        throw error
      }
      errors.push(errorRow(segments.join('/'), error))
    }
  }

  return { candidates, errors, truncated }
}

function gitRead(cwd: string, args: string[], maxBuffer = 32 * 1024, signal?: AbortSignal) {
  return gitExecFileAsync(
    [
      '--git-dir=.git',
      '--work-tree=.',
      '--literal-pathspecs',
      '-c',
      'core.fsmonitor=false',
      ...args
    ],
    { cwd, maxBuffer, timeout: 5_000, signal, env: offlineGitEnv(gitOptionalLocksDisabledEnv()) }
  )
}

async function readSnapshot(root: string): Promise<Snapshot> {
  const signal = AbortSignal.timeout(30_000)
  const { candidates, errors, truncated } = await discoverNestedSourceControlRepositories(
    root,
    signal
  )
  const repos = await mapWithConcurrency(
    [...candidates.values()],
    4,
    async ({ path, canonical }) => {
      try {
        const { stdout } = await gitRead(
          canonical,
          ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'],
          32 * 1024,
          signal
        )
        return { path, changes: parsePorcelainV1Records(stdout) }
      } catch (error) {
        return errorRow(path, error)
      }
    }
  )
  let remainingBytes = SNAPSHOT_BYTES
  let responseLimited = false
  const repositories = [
    ...repos.filter((row) => row.changes.length > 0 || 'error' in row),
    ...errors
  ]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((row) => {
      const bytes = Buffer.byteLength(JSON.stringify(row))
      if (bytes > remainingBytes) {
        responseLimited = true
        return errorRow(row.path, 'Folder change list exceeds the snapshot limit.')
      }
      remainingBytes -= bytes
      return row
    })
  return { candidates, repositories, truncated: truncated || signal.aborted || responseLimited }
}

function snapshotFor(root: string, refresh: boolean): Promise<Snapshot> {
  const running = inFlight.get(root)
  if (running) {
    return running
  }
  const hit = cached.get(root)
  if (!refresh && hit && hit.expires > Date.now()) {
    return Promise.resolve(hit.snapshot)
  }
  const pending = readSnapshot(root)
    .then((snapshot) => {
      cached.delete(root)
      cached.set(root, { expires: Date.now() + CACHE_MS, snapshot })
      if (cached.size > CACHE_ROOTS) {
        const oldest = cached.keys().next()
        if (!oldest.done) {
          cached.delete(oldest.value)
        }
      }
      return snapshot
    })
    .finally(() => inFlight.delete(root))
  inFlight.set(root, pending)
  return pending
}

export async function readNestedSourceControl(
  root: string,
  refresh: boolean
): Promise<NestedSourceControlSnapshot> {
  const { repositories, truncated } = await snapshotFor(await realpath(root), refresh)
  return { repositories, truncated }
}

export async function readNestedSourceControlDiff(
  root: string,
  request: NestedSourceControlDiffRequest
): Promise<string> {
  const canonicalRoot = await realpath(root)
  const snapshot = cached.get(canonicalRoot)?.snapshot
  const candidate = snapshot?.candidates.get(request.repository)
  const change = snapshot?.repositories
    .find((row) => row.path === request.repository)
    ?.changes.find((row) => row.path === request.path)
  if (!candidate || !change) {
    throw new Error('Refresh nested repositories before opening this diff.')
  }
  const cwd = await realpath(join(canonicalRoot, candidate.path))
  if (cwd !== candidate.canonical || !(await hasMarker(cwd))) {
    throw new Error('Nested repository changed location. Refresh and try again.')
  }

  const file = join(cwd, change.path)
  if (!contained(cwd, file) || file === cwd) {
    throw new Error('Invalid nested repository file path.')
  }
  const diff = ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames']
  if (change.xy === '??') {
    if (!contained(cwd, await realpath(dirname(file)))) {
      throw new Error('Nested file is no longer inside its repository.')
    }
    try {
      return (
        await gitRead(cwd, [...diff, '--no-index', '--', '/dev/null', change.path], 256 * 1024)
      ).stdout
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 1 &&
        'stdout' in error &&
        typeof error.stdout === 'string' &&
        error.stdout.length > 0 &&
        (!('stderr' in error) || !error.stderr)
      ) {
        return error.stdout
      }
      throw error
    }
  }

  const patches: string[] = []
  for (const [index, args] of [
    [0, ['--cached']],
    [1, []]
  ] as const) {
    if (change.xy[index] !== ' ') {
      const { stdout } = await gitRead(cwd, [...diff, ...args, '--', change.path], 256 * 1024)
      patches.push(stdout)
    }
  }
  return patches.filter(Boolean).join('\n')
}
