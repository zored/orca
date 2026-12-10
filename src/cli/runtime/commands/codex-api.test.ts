import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { launchCodexApi } from './codex-api'

it('refuses to launch with stale auth when the host key file is missing or empty', async () => {
  const home = await mkdtemp(join(tmpdir(), 'orca-codex-api-'))
  vi.stubEnv('HOME', home)
  vi.stubEnv('USERPROFILE', home)
  vi.stubEnv('ORCA_CLI_CWD', undefined)
  try {
    const keyFile = join(home, '.config', 'orca', 'openai-api-key')
    const codexHome = join(home, '.codex-api')
    await mkdir(codexHome)
    await writeFile(join(codexHome, 'auth.json'), '{"OPENAI_API_KEY":"test-only"}')
    await expect(launchCodexApi([], home)).rejects.toThrow(keyFile)
    await mkdir(dirname(keyFile), { recursive: true })
    await writeFile(keyFile, ' \r\n')
    await expect(launchCodexApi([], home)).rejects.toThrow(`API key file is empty: ${keyFile}`)
  } finally {
    vi.unstubAllEnvs()
    await rm(home, { recursive: true, force: true })
  }
})
