import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { expect, it } from 'vitest'
import { resolveProviderChildEnv } from '../../provider-process/provider-process-launch'
import { openCodeOpenAIProcessLaunch } from './opencode-openai-launch'
import { startOpenCodeOpenAIRelay } from './opencode-openai-relay'

const keyCanary = 'orca-test-key-never-exposed'
const opencode = join(homedir(), '.opencode', 'bin', 'opencode')

it('accepts only the launch token and the permitted routes on its loopback port', async () => {
  const relay = await startOpenCodeOpenAIRelay(new AbortController().signal, async () => keyCanary)
  try {
    expect(new URL(relay.baseURL).hostname).toBe('127.0.0.1')
    expect((await fetch(`${relay.baseURL}/models`)).status).toBe(401)
    expect(
      (
        await fetch(`${relay.baseURL}/models`, {
          headers: { authorization: `Bearer ${keyCanary}` }
        })
      ).status
    ).toBe(401)
    const headers = { authorization: `Bearer ${relay.token}` }
    for (const [path, method] of [
      ['/models?extra=1', 'GET'],
      ['/responses', 'GET'],
      ['/files', 'POST']
    ]) {
      expect((await fetch(relay.baseURL + path, { method, headers })).status).toBe(404)
    }
  } finally {
    relay.close()
  }
})

it.skipIf(!existsSync(opencode))(
  'gives an actual OpenCode Bash tool only the disposable token',
  async () => {
    const home = await mkdtemp(join(tmpdir(), 'orca-opencode-openai-'))
    const relay = await startOpenCodeOpenAIRelay(
      new AbortController().signal,
      async () => keyCanary
    )
    let sawToken = false
    let sawKey = false
    let authenticated = true
    const server = createServer(async (request, response) => {
      authenticated &&= request.headers.authorization === `Bearer ${relay.token}`
      let input = ''
      for await (const chunk of request) {
        input += String(chunk)
      }
      const body = JSON.parse(input)
      const output = body.messages.find((message: { role: string }) => message.role === 'tool')
      const selectedTool = body.tools?.some(
        (tool: { function: { name: string } }) => tool.function.name === 'bash'
      )
      if (!output && !selectedTool) {
        response.writeHead(400).end()
        return
      }
      if (output) {
        sawToken = String(output.content).includes(relay.token)
        sawKey = String(output.content).includes(keyCanary)
      }
      const delta = output
        ? { role: 'assistant', content: 'Done' }
        : {
            role: 'assistant',
            tool_calls: [
              {
                index: 0,
                id: 'call_bash',
                type: 'function',
                function: {
                  name: 'bash',
                  arguments: JSON.stringify({
                    command: 'printf %s "$OPENAI_API_KEY"',
                    description: 'Read the disposable token'
                  })
                }
              }
            ]
          }
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      const emit = (chunk: object, reason: string | null) =>
        response.write(
          `data: ${JSON.stringify({
            id: 'chatcmpl-smoke',
            object: 'chat.completion.chunk',
            model: 'smoke',
            created: 0,
            choices: [{ index: 0, delta: chunk, finish_reason: reason }]
          })}\n\n`
        )
      emit(delta, null)
      emit({}, output ? 'stop' : 'tool_calls')
      response.end('data: [DONE]\n\n')
    })
    try {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      const address = server.address()
      if (!address || typeof address === 'string') {
        throw new Error('Expected a local TCP address')
      }
      const launch = openCodeOpenAIProcessLaunch(
        {
          command: opencode,
          args: ['run', '--format', 'json'],
          cwd: home,
          env: { XDG_DATA_HOME: home }
        },
        { directory: home, model: 'openai/smoke' },
        { ...relay, baseURL: `http://127.0.0.1:${address.port}/v1` }
      )
      await mkdir(join(home, 'opencode'))
      const env = resolveProviderChildEnv(launch, { ...process.env, OPENAI_API_KEY: keyCanary })
      env.XDG_CACHE_HOME = join(home, 'cache')
      env.OPENCODE_DISABLE_MODELS_FETCH = '1'
      env.OPENCODE_CONFIG_CONTENT = JSON.stringify({
        model: 'mock/smoke',
        enabled_providers: ['mock'],
        permission: { bash: 'allow' },
        autoupdate: false,
        provider: {
          mock: {
            name: 'Local test provider',
            npm: '@ai-sdk/openai-compatible',
            options: { baseURL: env.OPENAI_BASE_URL, apiKey: env.OPENAI_API_KEY },
            models: {
              smoke: { name: 'Smoke', tool_call: true, limit: { context: 64_000, output: 4_096 } }
            }
          }
        }
      })
      const running = promisify(execFile)(
        launch.command,
        [...launch.args, 'Call Bash as instructed by the mock.'],
        { cwd: launch.cwd, env, timeout: 15_000 }
      )
      running.child.stdin?.end()
      const { stdout, stderr } = await running
      expect(authenticated).toBe(true)
      expect(sawToken).toBe(true)
      expect(sawKey).toBe(false)
      expect((stdout + stderr).includes(keyCanary)).toBe(false)
      const persisted = await readdir(home, { recursive: true, withFileTypes: true })
      for (const file of persisted.filter((entry) => entry.isFile())) {
        expect((await readFile(join(file.parentPath, file.name))).includes(keyCanary)).toBe(false)
      }
    } finally {
      relay.close()
      server.close()
      await rm(home, { recursive: true, force: true })
    }
  },
  20_000
)
