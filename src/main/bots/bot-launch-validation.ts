import type { Bot, BotAgent } from '../../shared/bot-types'
import type { BotLaunch } from '../../shared/bots/bot-launch'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { InvalidArgumentError } from '../runtime/rpc/core'
import {
  findCatalogModel,
  findCatalogOption,
  getAgentSessionOptionLaunchCatalog
} from '../../shared/agent-session/options/agent-session-option-catalog'
import { launchAcceptsChoice } from '../../shared/agent-session/options/launch/agent-session-option-launch'
import { optionCatalogAgent } from '../../shared/agent-session/options/option-catalog-agent'
import type { AgentSessionModelOption } from '../../shared/agent-session/options/model-catalog/agent-session-model-option'
import { explicitStructuredLaunchSeedOptions } from '../../shared/native-chat/input/session-options/native-chat-session-option-defaults'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'

function validateBotLaunch(
  agent: Bot['agent'],
  model: string | undefined,
  effort: string | undefined,
  listed: readonly AgentSessionModelOption[]
): void {
  const catalog = getAgentSessionOptionLaunchCatalog(agent)
  const row = model
    ? listed.find((entry) => entry.id === model || entry.resolvedModel === model)
    : undefined
  const seeded = catalog && model ? findCatalogModel(catalog, model) : undefined
  const claudeModel =
    model && /^(?:claude-[\w.-]+|(?:fable|opus|sonnet|haiku)(?:\[1m\])?)$/i.test(model)
  const codexModel = model && /^(?:gpt-|codex-|o[1-9](?:-|$))[\w.-]*$/i.test(model)
  const knownModel =
    agent === 'claude'
      ? claudeModel
      : agent === 'codex'
        ? codexModel
        : agent === 'opencode' || agent === 'opencode2'
          ? model && /^[^/\s]+\/[^/\s]+$/.test(model)
          : true
  if (model && !row && !seeded && !knownModel) {
    throw new InvalidArgumentError(`Model ${model} is not a model for agent ${agent}.`)
  }
  if (!effort) {
    return
  }
  const option = seeded
    ? findCatalogOption(seeded, 'effort')
    : catalog?.unknownModelOptions?.find((entry) => entry.id === 'effort')
  const supported =
    row && row.effortsKnown !== false
      ? [...row.efforts, ...(row.chatEfforts ?? [])].some((choice) => choice.value === effort)
      : catalog && option
        ? launchAcceptsChoice(catalog, seeded, option, effort)
        : !catalog || agent === 'opencode' || agent === 'opencode2'
  if (!supported) {
    throw new InvalidArgumentError(
      `Agent ${agent} model ${model ?? '(default)'} does not support effort ${effort}.`
    )
  }
}

export async function readBotLaunchModels(
  runtime: OrcaRuntimeService,
  bot: Pick<Bot, 'folderWorkspaceId'>,
  agent: BotAgent
): Promise<readonly AgentSessionModelOption[]> {
  const catalog = await runtime.structuredAgentModelCatalog()
  const listing = await catalog?.read({
    agent: optionCatalogAgent(agent),
    workspacePath: await runtime.resolveStructuredAgentCatalogWorkspacePath(
      `id:${folderWorkspaceKey(bot.folderWorkspaceId)}`
    ),
    savedOnly: true
  })
  return listing && listing.origin !== 'unknown' ? listing.models : []
}

export function validatePickedBotLaunch(
  runtime: OrcaRuntimeService,
  agent: BotAgent,
  launch: BotLaunch,
  models: readonly AgentSessionModelOption[]
): void {
  const model =
    launch.model ??
    explicitStructuredLaunchSeedOptions(runtime.requireStore().getSettings(), agent)?.model ??
    models.find((row) => row.isDefault)?.id ??
    getAgentSessionOptionLaunchCatalog(agent)?.models.find((row) => row.isDefault)?.id
  validateBotLaunch(agent, model, launch.options?.effort, models)
}
