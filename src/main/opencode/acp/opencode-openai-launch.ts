import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { isRecord } from '../../../shared/agent-status/child-work/agent-status-child-work-value-guards'
import { isDefinitiveAbsence } from '../../../shared/errors/definitive-filesystem-absence'
import type { AcpAgentConnectionOptions } from '../../acp/process/acp-agent-connection'
import type { ConnectAcpAgent } from '../../acp/process/acp-structured-connection'
import type { AcpStructuredLaunch } from '../../acp/launch/acp-structured-launch-resolution'
import {
  resolveProviderChildEnv,
  type ProviderProcessLaunch
} from '../../provider-process/provider-process-launch'
import { resolveOpenCodeDataDirectory } from '../accounts/opencode-data-directory'
import { readOpenCodeInlineConfig } from '../opencode-inline-config'
import { startOpenCodeOpenAIRelay } from './opencode-openai-relay'

type OpenCodeOpenAIConfig = { directory: string; model: string }

export async function readOpenCodeOpenAIConfig(
  launch: Pick<AcpStructuredLaunch, 'spec' | 'dataDirectory' | 'toolFree' | 'release'>
): Promise<OpenCodeOpenAIConfig | undefined> {
  if (
    process.platform !== 'darwin' ||
    launch.spec.agent !== 'opencode' ||
    !launch.dataDirectory ||
    launch.toolFree
  ) {
    return undefined
  }
  const path = join(launch.dataDirectory, 'opencode-openai-api.json')
  const text = await readFile(path, 'utf8').catch((error: unknown) => {
    if (!isDefinitiveAbsence(error)) {
      void launch.release?.().catch(() => undefined)
      throw error
    }
    return undefined
  })
  if (text === undefined) {
    return undefined
  }
  const model = readOpenCodeInlineConfig(text)?.model
  if (typeof model !== 'string' || !/^openai\/[A-Za-z0-9_.:-]+$/.test(model)) {
    void launch.release?.().catch(() => undefined)
    throw new Error('Set model in opencode-openai-api.json to an OpenAI provider/model ID.')
  }
  return { model, directory: join(launch.dataDirectory, 'opencode-openai-api') }
}

function resolveOpenCodeAPIPath(env: NodeJS.ProcessEnv): string {
  return join(resolveOpenCodeDataDirectory(env, env.HOME || homedir()), 'opencode-orca-openai.db')
}

export function openCodeOpenAIProcessLaunch(
  launch: ProviderProcessLaunch,
  config: OpenCodeOpenAIConfig,
  relay: { baseURL: string; token: string },
  modelIds?: readonly string[]
): ProviderProcessLaunch {
  const current = resolveProviderChildEnv(launch, process.env)
  const instructions = readOpenCodeInlineConfig(current.OPENCODE_CONFIG_CONTENT)?.instructions
  const isolated = {
    OPENCODE_CLIENT: 'acp',
    OPENCODE_AUTH_CONTENT: '{}',
    OPENCODE_TEST_HOME: config.directory,
    OPENCODE_ENABLE_QUESTION_TOOL: 'false',
    OPENCODE_DISABLE_PROJECT_CONFIG: '1',
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_DISABLE_SHARE: '1',
    OPENAI_API_KEY: relay.token,
    OPENAI_BASE_URL: relay.baseURL,
    NO_PROXY: [current.NO_PROXY ?? current.no_proxy, '127.0.0.1'].filter(Boolean).join(','),
    XDG_CONFIG_HOME: join(config.directory, 'config'),
    XDG_DATA_HOME: join(config.directory, 'data'),
    XDG_STATE_HOME: join(config.directory, 'state'),
    OPENCODE_DB: resolveOpenCodeAPIPath(current),
    OPENCODE_CONFIG_CONTENT: JSON.stringify({
      model: config.model,
      small_model: config.model,
      enabled_providers: ['openai'],
      share: 'disabled',
      autoupdate: false,
      provider: {
        openai: {
          options: { baseURL: relay.baseURL },
          ...(modelIds ? { whitelist: modelIds } : {})
        }
      },
      ...(Array.isArray(instructions) ? { instructions } : {})
    })
  }
  const envToDelete = new Set([...(launch.envToDelete ?? []), 'no_proxy'])
  for (const key of Object.keys(current)) {
    if (key.startsWith('OPENCODE_') || key.startsWith('OPENAI_')) {
      envToDelete.add(key)
    }
  }
  for (const key of Object.keys(isolated)) {
    envToDelete.delete(key)
  }
  return {
    ...launch,
    args: [...launch.args, '--pure'],
    env: { ...launch.env, ...isolated },
    envToDelete: [...envToDelete]
  }
}

export async function listOpenAIProjectModelIds(
  relay: { baseURL: string; token: string },
  signal?: AbortSignal
): Promise<string[]> {
  const timeout = AbortSignal.timeout(15_000)
  const response = await fetch(`${relay.baseURL}/models`, {
    headers: { authorization: `Bearer ${relay.token}` },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  })
  if (!response.ok) {
    throw new Error(`OpenAI model discovery failed (HTTP ${response.status}).`)
  }
  const body: unknown = await response.json()
  if (!isRecord(body) || !Array.isArray(body.data)) {
    throw new Error('OpenAI returned an invalid model list.')
  }
  return body.data.flatMap((model: unknown) =>
    isRecord(model) && typeof model.id === 'string' ? [model.id] : []
  )
}

async function prepareOpenCodeOpenAISpawn(
  launch: ProviderProcessLaunch,
  config: OpenCodeOpenAIConfig,
  signal: AbortSignal | undefined
) {
  await mkdir(config.directory, { recursive: true, mode: 0o700 })
  const database = resolveOpenCodeAPIPath(resolveProviderChildEnv(launch, process.env))
  await mkdir(dirname(database), { recursive: true, mode: 0o700 })
  const relay = await startOpenCodeOpenAIRelay(signal)
  try {
    signal?.throwIfAborted()
    const modelIds = await listOpenAIProjectModelIds(relay, signal)
    if (!modelIds.includes(config.model.slice('openai/'.length))) {
      throw new Error(`OpenAI does not list the configured model ${config.model} for this project.`)
    }
    signal?.throwIfAborted()
    return {
      launch: openCodeOpenAIProcessLaunch(launch, config, relay, modelIds),
      close: relay.close
    }
  } catch (error) {
    relay.close()
    throw error
  }
}

export async function connectOpenCodeOpenAI(
  connect: ConnectAcpAgent,
  processLaunch: ProviderProcessLaunch,
  options: AcpAgentConnectionOptions,
  config: OpenCodeOpenAIConfig,
  spawning: Pick<AcpStructuredLaunch, 'prefixArgs' | 'release'>,
  signal: AbortSignal | undefined,
  closedBeforeSpawn: () => void
) {
  let api: Awaited<ReturnType<typeof prepareOpenCodeOpenAISpawn>> | undefined
  try {
    api = await prepareOpenCodeOpenAISpawn(
      { ...processLaunch, args: [...spawning.prefixArgs, 'acp'] },
      config,
      signal
    )
    closedBeforeSpawn()
    const opened = connect(api.launch, options)
    opened.onExit(api.close)
    return opened
  } catch (error) {
    api?.close()
    await spawning.release?.().catch(() => undefined)
    throw error
  }
}
