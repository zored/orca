// `bots.update`: the owner-only fields refused to anyone else, then the update and what follows it.
import type { BotUpdateParams } from '../../../../shared/rpc-contract/bots-params'
import { ownerOnly } from './bots-caller-gates'
import { botShareScopedView } from '../../../bots/team-share/bot-share-scoped-view'
import { dropUnreadBotRequests } from './orchestration/messaging/bot-request-outcome'
import { releaseHeldBotMail } from '../../../bots/bot-paused-mail'
import { InvalidArgumentError, type RpcContext } from '../core'
import { botShareScopeOf } from '../../../bots/team-share/bot-share-chats'
import { syncBotHomePermission } from '../../../bots/bot-home-permission-sync'
import { relinkBotSkills } from '../../../bots/bot-skill-projects'
import {
  getBotProjectDisabledSkills,
  mergeBotEffectiveSkillRepoIds
} from '../../../bots/bot-project-runtime-env'
import { linkBotOwnSkills } from '../../../bots/bot-own-skills'
import { botHomeFolder } from '../../../bots/bot-home'
import { advanceBotToolsEpoch } from '../../../bots/bot-tools-revision'
import { botToolRelay } from '../../../bots/tool-relay/bot-tool-relay'
import { syncBotLaunchOptions } from '../../../bots/bot-launch-sync'
import { normalizeBotProjectUpdate } from '../../../../shared/bots/bot-project-context'
import { sameBotAgentSetup } from '../../../../shared/bots/bot-agent-setup'
import type { Bot } from '../../../../shared/bot-types'
import { BOT_TELEGRAM_OFF } from '../../../../shared/connector-bot-telegram-contract'
import { telegramConnectorOn } from '../../../telegram/telegram-switch'
import { readBotLaunchModels, validatePickedBotLaunch } from '../../../bots/bot-launch-validation'
import { requireStructuredHost } from '../../../bots/bot-structured-host'
import { botEffectiveLaunchOptions } from '../../../bots/bot-start-options'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { isAgentRpcCaller } from '../callers/rpc-caller-identity'

export async function updateBot(params: BotUpdateParams, context: RpcContext) {
  const u = params.updates
  const isTeammate = Boolean(botShareScopeOf(context))
  if (u.homeInherit) {
    if (
      isTeammate ||
      context.plugin ||
      !isAgentRpcCaller(context.caller) ||
      Object.keys(u).length !== 1
    ) {
      throw new InvalidArgumentError(
        'Only the owner CLI can request Home inheritance, without other edits.'
      )
    }
    const { runtime } = context
    runtime.bots.assertEnabled()
    const host = await requireStructuredHost(runtime)
    const lookup = () => runtime.bots.list().find((entry) => entry.id === params.botId)
    const bot = lookup()
    const sessionId = bot?.chatSessionId
    if (!bot || !sessionId) {
      throw new InvalidArgumentError('The bot has no existing Home Chat.')
    }
    const options = botEffectiveLaunchOptions(runtime.requireStore().getSettings(), bot)
    const inherited = await host.mutations.inheritHomeLaunch(sessionId, {
      workspaceId: folderWorkspaceKey(bot.folderWorkspaceId),
      provider: bot.agent,
      options,
      isCurrent: () => {
        const current = lookup()
        return current?.chatSessionId === sessionId && sameBotAgentSetup(current, bot)
      }
    })
    return {
      bot,
      home: { sessionId, agent: bot.agent, ...inherited, source: 'bot', applies: 'next-turn' }
    }
  }
  if (isTeammate && (u.agent !== undefined || u.launch !== undefined)) {
    throw new InvalidArgumentError("Only the owner can change the bot's default agent and model.")
  }
  if (u.slackMirror !== undefined) {
    const refusal = 'Only the owner can change what posts to Slack'
    ownerOnly(context, refusal)
    if (isTeammate) {
      throw new InvalidArgumentError(refusal)
    }
  }
  if (u.telegramMirror !== undefined) {
    const refusal = 'Only the owner can change what posts to Telegram'
    ownerOnly(context, refusal)
    if (isTeammate) {
      throw new InvalidArgumentError(refusal)
    }
  }
  if ((u.telegramBots !== undefined || u.telegramMirror !== undefined) && !telegramConnectorOn()) {
    throw new Error(BOT_TELEGRAM_OFF)
  }
  if (
    u.members !== undefined ||
    u.addMembers !== undefined ||
    u.removeMember !== undefined ||
    u.removeMembers !== undefined ||
    u.permissionMode !== undefined ||
    u.projectId !== undefined ||
    u.projectSecretGrants !== undefined
  ) {
    const refusal = 'Only your owner changes your Who can ask or permissions, in Orca.'
    ownerOnly(context, refusal)
    // A teammate's Orca may rename the shared agent, not change who reaches it or its permission.
    if (isTeammate) {
      throw new InvalidArgumentError(refusal)
    }
  }
  if (
    isTeammate &&
    (u.slack !== undefined ||
      u.slackApps !== undefined ||
      u.linear !== undefined ||
      u.linearWorkspaces !== undefined ||
      u.github !== undefined ||
      u.discordServers !== undefined ||
      u.telegramBots !== undefined ||
      u.larkApps !== undefined)
  ) {
    throw new InvalidArgumentError(
      'Only the owner can change connector bindings through bots.update.'
    )
  }
  const { runtime } = context
  const launchBot =
    u.launch?.model || u.launch?.options?.effort
      ? runtime.bots.list().find((entry) => entry.id === params.botId)
      : undefined
  const catalogAgent = launchBot ? (u.agent ?? launchBot.agent) : undefined
  const listed =
    launchBot && catalogAgent ? await readBotLaunchModels(runtime, launchBot, catalogAgent) : []
  let projectChanged = false
  const prior: { setup: Pick<Bot, 'agent' | 'launch'> | null } = { setup: null }
  const bot = await context.runtime.bots.update(params.botId, (current) => {
    const agent = u.agent ?? current.agent
    if (u.launch?.model || u.launch?.options?.effort) {
      validatePickedBotLaunch(runtime, agent, u.launch, catalogAgent === agent ? listed : [])
    }
    prior.setup = { agent: current.agent, ...(current.launch ? { launch: current.launch } : {}) }
    const normalized = normalizeBotProjectUpdate(current.projectId, params.updates)
    projectChanged =
      params.updates.projectId !== undefined && current.projectId !== normalized.projectId
    return normalized
  })
  if (prior.setup && !sameBotAgentSetup(prior.setup, bot)) {
    await syncBotLaunchOptions(context.runtime, bot.id, bot.agent, prior.setup)
  }
  if (params.updates.permissionMode !== undefined) {
    await syncBotHomePermission(context.runtime, bot.id)
  }
  if (params.updates.skillProjects !== undefined || params.updates.projectId !== undefined) {
    // Replies after the links and caches change, so a `/` menu opened next lists them.
    const repos = context.runtime.listRepos()
    const projectStore = {
      getRepo: (repoId: string) => repos.find((entry) => entry.id === repoId),
      getProjects: () => context.runtime.listProjects(),
      getProjectHostSetups: () => context.runtime.listVisibleProjectHostSetups()
    }
    const effectiveSkillProjects = mergeBotEffectiveSkillRepoIds(bot, projectStore)
    const disabledSkills = getBotProjectDisabledSkills(bot, projectStore)
    await relinkBotSkills({ ...bot, skillProjects: effectiveSkillProjects }, repos, disabledSkills)
  }
  if (projectChanged) {
    // Drop live host MCP reach immediately and relaunch running chats on next turn with the new project.
    const home = botHomeFolder(bot)
    advanceBotToolsEpoch(home)
    await botToolRelay.revokeHostMcp(bot.id, home)
    context.runtime.notifyMcpServersChanged()
  }
  if (prior.setup?.agent !== bot.agent) {
    await linkBotOwnSkills(botHomeFolder(bot), { agent: bot.agent }).catch((error: unknown) => {
      console.warn("[bots] the bot's own skills could not be linked", bot.id, error)
    })
  }
  if (params.updates.paused === true) {
    await dropUnreadBotRequests(context.runtime, bot.id, 'paused')
  } else if (params.updates.paused === false && !bot.paused) {
    // Every resume, not only a seen transition: a pause still being saved reads as unpaused here.
    releaseHeldBotMail(context.runtime, bot)
  }
  const { removeMember, removeMembers = [], addMembers = [] } = params.updates
  // Who can ask decides who may make this host run commands, so the device that changed it is kept on record.
  const removed = [...(removeMember ? [removeMember] : []), ...removeMembers]
  const changes = [
    ...removed.map((key) => ({ change: 'removed', key })),
    ...addMembers.map((member) => ({ change: 'added', key: member }))
  ]
  for (const { change, key } of changes) {
    console.info(`[bots] person ${change} ${change === 'added' ? 'to' : 'from'} Who can ask`, {
      botId: params.botId,
      source: key.source ?? 'slack',
      memberId: key.id,
      deviceId: context.pairedDeviceId ?? null
    })
  }
  // A teammate's copy, as their list has it: never the share list, and their own Home.
  return { bot: botShareScopedView(context)?.['bots.list']([bot])[0] ?? bot }
}
