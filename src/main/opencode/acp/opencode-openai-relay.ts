import { runProcess, spawnProcess } from '@orca/process-host'
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline'
import { nodeModeEnv } from '../../../shared/runtime/install-sibling-require'

const relaySource = String.raw`
const { timingSafeEqual } = require('node:crypto')
const { createServer } = require('node:http')
const { request } = require('node:https')
const { createInterface } = require('node:readline')
const { pipeline } = require('node:stream')
const control = createInterface({ input: process.stdin })
control.on('close', () => process.exit(0))
control.once('line', (line) => {
  const { key, token } = JSON.parse(line)
  const auth = Buffer.from('Bearer ' + token)
  const allowed = new Set(['GET /v1/models', 'POST /v1/responses', 'POST /v1/chat/completions'])
  const reject = (response, status, message) => {
    response.writeHead(status, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ error: { message } }))
  }
  const server = createServer((incoming, outgoing) => {
    const supplied = Buffer.from(incoming.headers.authorization || '')
    if (supplied.length !== auth.length || !timingSafeEqual(supplied, auth)) {
      return reject(outgoing, 401, 'Invalid OpenCode relay token')
    }
    if (!allowed.has(incoming.method + ' ' + incoming.url)) {
      return reject(outgoing, 404, 'Route unavailable on the OpenCode OpenAI relay')
    }
    const upstream = request(new URL(incoming.url, 'https://api.openai.com'), {
      method: incoming.method,
      headers: {
        authorization: 'Bearer ' + key,
        ...(incoming.method === 'POST' ? { 'content-type': 'application/json' } : {}),
        ...(incoming.headers['content-length'] ? { 'content-length': incoming.headers['content-length'] } : {})
      },
      timeout: 300_000
    }, (reply) => {
      const status = reply.statusCode || 502
      if (status < 200 || status >= 300) {
        reply.destroy()
        return reject(outgoing, status < 400 ? 502 : status, 'OpenAI API returned HTTP ' + status)
      }
      outgoing.writeHead(status, {
        'content-type': reply.headers['content-type'] || 'application/json'
      })
      pipeline(reply, outgoing, () => {})
    })
    upstream.on('timeout', () => upstream.destroy())
    upstream.on('error', () => {
      if (outgoing.headersSent) outgoing.destroy()
      else reject(outgoing, 502, 'OpenAI API request failed')
    })
    outgoing.on('close', () => upstream.destroy())
    incoming.on('error', () => upstream.destroy())
    incoming.pipe(upstream)
  })
  server.on('error', () => process.exit(1))
  server.listen(0, '127.0.0.1', () => console.log(server.address().port))
})
`

async function readOpenAIKey(signal?: AbortSignal): Promise<string> {
  try {
    const result = await runProcess({
      program: '/usr/bin/security',
      args: ['find-generic-password', '-a', 'openai', '-s', 'api', '-w'],
      timeoutMs: 30_000,
      maxOutputBytes: 4096,
      signal
    })
    const key = result.stdout.trim()
    if (result.code === 0 && !result.outputTruncated && /^[A-Za-z0-9_-]+$/.test(key)) {
      return key
    }
  } catch {
    // The command's output can contain credential material.
  }
  signal?.throwIfAborted()
  throw new Error(
    'Cannot read the OpenCode OpenAI API key from macOS Keychain (service api, account openai).'
  )
}

export async function startOpenCodeOpenAIRelay(
  signal: AbortSignal | undefined,
  readKey: (signal?: AbortSignal) => Promise<string> = readOpenAIKey
): Promise<{ baseURL: string; token: string; close: () => void }> {
  signal?.throwIfAborted()
  const token = randomBytes(32).toString('hex')
  const key = await readKey(signal)
  signal?.throwIfAborted()
  const child = spawnProcess({
    program: process.execPath,
    args: ['-e', relaySource],
    env: nodeModeEnv(),
    stdio: 'pipe'
  })
  child.stderr.resume()
  const close = () => {
    child.kill()
  }
  signal?.addEventListener('abort', close, { once: true })
  child.stdin.on('error', close)
  const output = createInterface({ input: child.stdout })
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    const port = await new Promise<number>((resolve, reject) => {
      const failed = () => reject(new Error('Could not start the OpenCode OpenAI API relay.'))
      timeout = setTimeout(failed, 5_000)
      child.on('error', failed)
      child.once('exit', failed)
      output.once('line', (line) => {
        const value = Number(line)
        if (!Number.isInteger(value) || value < 1 || value > 65_535) {
          failed()
        } else {
          resolve(value)
        }
      })
      child.stdin.write(`${JSON.stringify({ key, token })}\n`)
    })
    signal?.throwIfAborted()
    return { baseURL: `http://127.0.0.1:${port}/v1`, token, close }
  } catch (error) {
    close()
    throw error
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', close)
    output.close()
  }
}
