import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { removeTree } from '../../shared/file-write/windows-transient-lock-removal'
import { gitExecFileAsync } from '../git/command-runner/git-exec-file'
import { installRealWorkerThreadChildProcesses } from '../worker-thread-child-process/worker-thread-child-process-real.test-fixtures'
import {
  discoverNestedSourceControlRepositories,
  readNestedSourceControl,
  readNestedSourceControlDiff
} from './nested-source-control'

installRealWorkerThreadChildProcesses()

let sandbox: string
let forest: string
const git = (cwd: string, ...args: string[]) => gitExecFileAsync(args, { cwd })

beforeEach(async () => {
  sandbox = await mkdtemp(join(tmpdir(), 'orca-nested-source-control-'))
  forest = join(sandbox, 'forest')
  await mkdir(forest)
})

afterEach(async () => {
  await removeTree(sandbox)
})

it('reads linked worktrees once, refuses to descend outside, and returns a broken repo row', async () => {
  const upstream = join(sandbox, 'primary')
  const checkout = join(sandbox, 'checkout')
  const outside = join(sandbox, 'outside')
  await mkdir(upstream)
  await mkdir(join(outside, 'ignored', '.git'), { recursive: true })
  await git(upstream, 'init', '-q')
  await writeFile(join(upstream, 'tracked.txt'), 'before\n')
  await git(upstream, 'add', 'tracked.txt')
  await git(
    upstream,
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'fixture'
  )
  await git(upstream, 'worktree', 'add', '--detach', checkout)
  await symlink(checkout, join(forest, 'linked'), 'junction')
  await symlink(forest, join(forest, 'cycle'), 'junction')
  await symlink(outside, join(forest, 'outside'), 'junction')
  await mkdir(join(forest, 'broken'))
  await writeFile(join(forest, 'broken', '.git'), 'invalid gitfile')
  await mkdir(join(forest, 'clean'))
  await git(join(forest, 'clean'), 'init', '-q')
  await writeFile(join(checkout, 'tracked.txt'), 'after\n')
  await writeFile(join(checkout, 'new file.txt'), 'untracked\n')

  const snapshot = await readNestedSourceControl(forest, false)
  expect(snapshot.truncated).toBe(false)
  expect(snapshot.repositories.map((repo) => repo.path)).toEqual(['broken', 'linked'])
  expect(snapshot.repositories[0]?.error).toContain('invalid gitfile')
  expect(snapshot.repositories[1]?.changes).toEqual([
    { path: 'tracked.txt', xy: ' M' },
    { path: 'new file.txt', xy: '??' }
  ])
  await expect(
    readNestedSourceControlDiff(forest, { repository: 'linked', path: 'tracked.txt' })
  ).resolves.toContain('+after')
  await expect(
    readNestedSourceControlDiff(forest, { repository: 'linked', path: 'new file.txt' })
  ).resolves.toContain('+untracked')
  await expect(
    readNestedSourceControlDiff(forest, { repository: 'linked', path: '../tracked.txt' })
  ).rejects.toThrow('Refresh nested repositories')

  await writeFile(join(checkout, 'later.txt'), 'later\n')
  expect(await readNestedSourceControl(forest, false)).toEqual(snapshot)
  const refreshed = await readNestedSourceControl(forest, true)
  expect(refreshed.repositories[1]?.changes.map((file) => file.path)).toContain('later.txt')
}, 20_000)

it('caps discovery depth and number of repositories before running Git', async () => {
  await mkdir(join(forest, 'one', 'two', 'three', 'four', 'deep', '.git'), { recursive: true })
  const signal = new AbortController().signal
  expect((await discoverNestedSourceControlRepositories(forest, signal)).candidates.size).toBe(0)
  for (let index = 0; index <= 150; index++) {
    await mkdir(join(forest, `repo-${index}`, '.git'), { recursive: true })
  }
  const scan = await discoverNestedSourceControlRepositories(forest, signal)
  expect(scan.candidates.size).toBe(150)
  expect(scan.truncated).toBe(true)
})
