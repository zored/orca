import { SHARE_BY_BOT } from '../../../../shared/bots/bot-share-rpc-methods'
import {
  BotChatReset,
  BotSessionStart,
  type BotChatResetParams
} from '../../../../shared/rpc-contract/bots-params'
import {
  runtimeBotChats,
  startBotSession,
  botOnAgent,
  requireStructuredHost
} from '../../../bots/bot-chat-session'
import { reportBotHomeReplacementFailure } from '../../../bots/bot-home-save'
import { botHome } from '../../../../shared/bots/bot-home-of'
import { showBotSessionTab } from '../../../bots/bot-session-tab-show'
import { openEmptyBotChat, runtimeBotChatTreeHost } from '../../../bots/bot-chat-tree-host'
import { newHomeChatOf } from './bots-caller-home'
import { createChatOrcaSessionIdResolver } from '../../orchestration/addressing/session-lineage/canonical-orca-session-id'
import { namedOrCallerBot } from './bots-caller-bot'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'
import { OWNER_ACTS_FOR } from '../../../../shared/bots/bot-acts-for'
import { botShareScopeOf, emptyChatReusableBy } from '../../../bots/team-share/bot-share-chats'
import { startBotShareSession } from '../../../bots/team-share/bot-share-session-start'
import { botOnSetup } from '../../../../shared/bots/bot-agent-setup'
import { readBotLaunchModels, validatePickedBotLaunch } from '../../../bots/bot-launch-validation'
import { hostOffersNewChatAgent } from './bots-agent-choices'

/** New Home Chat: from Orca, a script, or the bot's own Home Chat, whatever started its turn. */
async function newHomeChat(params: BotChatResetParams, context: RpcContext) {
  const { runtime } = context
  runtime.bots.assertEnabled()
  const { bot, caller, callerBot } = namedOrCallerBot(params, context)
  const rootOf = createChatOrcaSessionIdResolver()
  const of = newHomeChatOf({
    scope: botShareScopeOf(context),
    bot,
    caller,
    callerBot,
    rootOf
  })
  // Its old Home's queued messages move over; requests it never read are dropped.
  if (params.setup && params.setup !== 'current') {
    const { agent, launch } = params.setup
    if (agent !== bot.agent && !(await hostOffersNewChatAgent(runtime, agent))) {
      throw new InvalidArgumentError(`Agent ${agent} is not available on this host.`)
    }
    if (launch) {
      validatePickedBotLaunch(
        runtime,
        agent,
        launch,
        await readBotLaunchModels(runtime, bot, agent)
      )
    }
  }
  const retiring = botHome(bot, of)
  const isOwnTurn = caller && retiring && rootOf(caller) === rootOf(retiring)
  const replacement = runtimeBotChats(runtime).reset(
    bot.id,
    of,
    caller,
    params.setup,
    isOwnTurn ? (params.expectedHomeSessionId ?? retiring) : params.expectedHomeSessionId
  )
  if (isOwnTurn) {
    // The CLI must leave its own turn before the queued save can start.
    void replacement
      .catch(async (error: unknown) => {
        await reportBotHomeReplacementFailure(await requireStructuredHost(runtime), retiring, error)
      })
      .catch((error: unknown) =>
        console.error('[bots] Could not display Home Chat replacement failure', error)
      )
    return { sessionId: null, scheduled: true }
  }
  const sessionId = await replacement
  return { sessionId }
}

export const BOT_CHAT_LAUNCH_METHODS = [
  defineMethod({
    name: 'bots.chat.reset',
    permission: 'workspace',
    share: SHARE_BY_BOT,
    params: BotChatReset,
    handler: newHomeChat
  }),
  defineMethod({
    // A new conversation beside the Chat, started the way the bot's thread sessions are.
    name: 'bots.session.start',
    permission: 'workspace',
    share: SHARE_BY_BOT,
    params: BotSessionStart,
    handler: async (params, context) => {
      const { runtime } = context
      runtime.bots.assertEnabled()
      const bot = runtime.bots.list().find((entry) => entry.id === params.botId)
      if (!bot) {
        throw new Error('bot_not_found')
      }
      const agent = params.agent ?? bot.agent
      if (params.launch) {
        validatePickedBotLaunch(
          runtime,
          agent,
          params.launch,
          await readBotLaunchModels(runtime, bot, agent)
        )
      }
      const onAgent = params.launch
        ? botOnSetup(bot, { agent, launch: params.launch })
        : botOnAgent(bot, params.agent)
      const botLaunchSource =
        params.agent === undefined && params.launch === undefined ? 'bot' : 'chat'
      const share = botShareScopeOf(context)
      if (share) {
        // A teammate picks from the agents the owner's + menu offers, and no other.
        if (
          onAgent.agent !== bot.agent &&
          !(await hostOffersNewChatAgent(runtime, onAgent.agent))
        ) {
          throw new Error('agent_not_offered')
        }
        return {
          sessionId: await startBotShareSession(runtime, onAgent, share, {
            newChatId: params.newChatId,
            botLaunchSource
          })
        }
      }
      // Like a blank page: an empty chat already open is the new chat, not one more.
      const empty = await openEmptyBotChat(
        runtimeBotChatTreeHost(runtime),
        onAgent,
        emptyChatReusableBy(runtime, null),
        botLaunchSource
      ).catch((error: unknown) => {
        console.error('[bots] failed to look for an empty chat to reuse:', error)
        return null
      })
      // The owner's own chat, as Home Chat is: recorded so a /clear never leaves it unattributed.
      const actsFor = { actsFor: [...OWNER_ACTS_FOR] }
      if (empty === null) {
        return { sessionId: await startBotSession(runtime, onAgent, { actsFor, botLaunchSource }) }
      }
      await showBotSessionTab(runtime, onAgent, empty).catch((error: unknown) =>
        console.error('[bots] reused chat tab was not opened:', error)
      )
      return { sessionId: empty }
    }
  })
]
