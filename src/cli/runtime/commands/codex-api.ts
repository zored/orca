import { runProcess, spawnProcess } from '@orca/process-host'
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { resolveCliCommandAsync } from '../../../shared/shell/command-resolution/node-cli-command-async-resolution'

const API_AUTH_ARGS = [
  '-c',
  'cli_auth_credentials_store="file"',
  '-c',
  'forced_login_method="api"'
] as const

export async function launchCodexApi(args: string[], cwd: string): Promise<number> {
  if (process.env.ORCA_CLI_CWD) {
    throw new Error('Run codex-api with the Orca CLI installed on the execution host.')
  }
  const home = homedir()
  const keyPath = join(home, '.config', 'orca', 'openai-api-key')
  const key = (
    await readFile(keyPath, 'utf8').catch(() => {
      throw new Error(`Could not read the Codex API key file: ${keyPath}`)
    })
  ).trim()
  if (!key) {
    throw new Error(`The Codex API key file is empty: ${keyPath}`)
  }

  const program = await resolveCliCommandAsync('codex', { skipWindowsAppExecutionAliases: true })
  const codexHome = join(home, '.codex-api')
  const env: NodeJS.ProcessEnv = { ...process.env, CODEX_HOME: codexHome }
  delete env.OPENAI_API_KEY
  delete env.CODEX_API_KEY
  delete env.CODEX_ACCESS_TOKEN

  await mkdir(codexHome, { recursive: true, mode: 0o700 })
  // Publish Codex's auth file atomically so concurrent launches cannot read a partial login.
  const loginHome = await mkdtemp(join(codexHome, 'login-'))
  try {
    const login = await runProcess({
      program,
      args: ['login', ...API_AUTH_ARGS, '--with-api-key'],
      env: { ...env, CODEX_HOME: loginHome },
      cwd,
      input: key
    }).catch(() => null)
    if (login?.code !== 0) {
      throw new Error(
        `Codex API-key login failed using ${keyPath}. Check that Codex is installed and supports login --with-api-key.`
      )
    }
    await rename(join(loginHome, 'auth.json'), join(codexHome, 'auth.json'))
  } finally {
    await rm(loginHome, { recursive: true, force: true })
  }

  const pasteArgs = process.platform === 'win32' ? [] : ['-c', 'disable_paste_burst=true']
  const codexArgs = [...API_AUTH_ARGS, ...pasteArgs, ...args]
  if (process.platform !== 'win32' && typeof process.execve === 'function') {
    process.execve(program, [program, ...codexArgs], env)
  }

  return new Promise((resolve, reject) => {
    const child = spawnProcess({ program, args: codexArgs, cwd, env, stdio: 'inherit' })
    // Codex shares the foreground console and handles Ctrl+C.
    const onInterrupt = () => {}
    const onTerminate = () => {
      child.kill()
    }
    function cleanUp() {
      process.off('SIGINT', onInterrupt)
      process.off('SIGTERM', onTerminate)
    }
    process.on('SIGINT', onInterrupt)
    process.on('SIGTERM', onTerminate)
    child.once('error', (error) => {
      cleanUp()
      reject(error)
    })
    child.once('exit', (code) => {
      cleanUp()
      resolve(code ?? 1)
    })
  })
}
