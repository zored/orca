import { SHARE_BY_BOT, SHARE_SCOPED } from '../../../../shared/bots/bot-share-rpc-methods'
import type { BotRosterEntry } from '../../../../shared/bot-roster'
import { yieldToEventLoop } from '../../../../shared/concurrency/event-loop-yield'
import {
  BotActivityRead,
  BotAvatarRead,
  BotAvatarUpload,
  BotDelete,
  BotRoster,
  BotSkillProjectsScan,
  BotStop,
  BotUpdate
} from '../../../../shared/rpc-contract/bots-params'
import {
  BotSlackIconUpload,
  BotSlackIconWanted
} from '../../../../shared/rpc-contract/bot-avatar-params'
import { readSharedBotActivity } from '../../../bots/bot-activity-host'
import { readPairedBotRosters, withPairedBotRosters } from '../../../bots/paired-bot-rosters'
import { connectedClientRosters } from '../../orchestration/federation/client-asks/client-ask-listeners'
import { clientAskCallerBotId } from '../../orchestration/federation/client-asks/client-ask-root-session'
import { botOfSession } from '../../../bots/bot-session-tabs'
import { BOT_CREATE_METHOD } from './bots-create'
import { updateBot } from './bots-update'
import { BOT_AGENT_CHOICES_METHOD } from './bots-agent-choices'
import { BOT_CHATS_METHODS, botChatsSummary, readBotChatsNow } from './bots-chats'
import { BOT_ASKS_METHOD } from './bots-asks'
import { BOT_CHAT_TREE_METHODS } from './bots-chat-tree'
import { BOT_CHAT_LAUNCH_METHODS } from './bots-chat-launch'
import { BOT_MEMORY_METHODS } from './bots-memory'
import { BOT_KICKOFF_METHODS } from './bots-kickoff'
import { deleteBotHandler } from './bots-delete-cleanup'
import { stopBotAgents } from './bots-stop'
import { defineMethod, notShared } from '../core'
import { botSkillProjectViews } from '../../../bots/bot-skill-projects'
import { botOwnSkillsView } from '../../../bots/bot-own-skills'
import { botHomeFolder } from '../../../bots/bot-home'
import { itemsSeenForViewer, itemsViewerOf } from './bots-items-owner-person'
import { listedBotsFacts, listedNeedsYouFacts, needsLegacyBotCounts } from './bots-list-facts'
import { normalizeBotSidebarView } from '../../../../shared/bots/bot-sidebar-view'
import { orcaSignInServer } from '../../../bots/orca-sign-in-server'
import { botShareScopeOf } from '../../../bots/team-share/bot-share-chats'
import { botShareScopedView } from '../../../bots/team-share/bot-share-scoped-view'

// Off, nothing creates a bot or opens its Chat; listing, editing and deleting stay.
export const BOT_METHODS = [
  defineMethod({
    name: 'bots.list',
    permission: 'workspace',
    share: SHARE_SCOPED,
    params: null,
    // webhooks: whether this host's Orca Cloud takes them, so a bot can be offered webhook.call;
    // threadReplies: whether it binds an event's run to its thread, for --results-to thread.
    // githubEvents2: whether it sends GitHub's newer events and label=, for trigger-options.
    // githubWorkflows: whether it sends github.workflow_finished, for trigger-options.
    // githubCiFinished: whether it sends github.ci_finished, for trigger-options and watch-pr.
    // waits: each bot's active waits; needsYou: its visible Needs you items for this caller.
    // connectorNeedsSignIn: Orca Cloud refused this host's sign-in, so nothing reaches its bots.
    // connectorStatus: signed out, needs sign-in (the app is signed in but the connector refuses it),
    // can't reach Orca Cloud, refused (connectorMessage says why), or ok; absent without Orca Cloud.
    // signInServer: this host's name when it is a headless server, whose signed-out copy names it;
    // null with a window (an older host omits it, so the CLI can't tell which).
    handler: async (_params, context) => {
      const { runtime } = context
      const listing = runtime.bots.listing()
      const share = botShareScopedView(context)
      const scope = botShareScopeOf(context)
      const legacy = needsLegacyBotCounts(context)
      if (share && scope) {
        // None of this host's own state; the teammate's own Needs you count.
        return {
          bots: share['bots.list'](listing.bots),
          botsEnabled: listing.botsEnabled,
          ...(await listedNeedsYouFacts(runtime, { legacy, teammate: scope }))
        }
      }
      const viewer = itemsViewerOf(context)
      const webhooks = runtime.getWebhooks()
      const signInServer = orcaSignInServer(runtime)
      return {
        ...listing,
        // An empty map, not an absent one, says this host keeps item marks: clients tell it from an older host.
        bots: listing.bots.map((bot) => ({
          ...bot,
          itemsSeen: itemsSeenForViewer(viewer, bot),
          itemActivityMarks: bot.itemActivityMarks ?? {}
        })),
        // The host's Bot options, so a phone lists its bots as this sidebar does.
        botSidebarView: normalizeBotSidebarView(runtime.getUIState().botSidebarView),
        ...(listing.bots.length > 0 ? await listedBotsFacts(runtime, legacy) : {}),
        ...(webhooks ? { webhooks: webhooks.advertised() } : {}),
        ...(runtime.getConnectorCloud()?.botListFacts() ?? {
          threadReplies: false,
          githubEvents2: false,
          githubWorkflows: false,
          githubCiFinished: false
        }),
        signInServer
      }
    }
  }),
  defineMethod({
    name: 'bots.roster',
    permission: 'workspace',
    share: SHARE_SCOPED,
    params: BotRoster,
    handler: async (params, context) => {
      const { runtime } = context
      const share = botShareScopedView(context)
      if (share) {
        return { bots: share['bots.roster']() }
      }
      // A session id names a chat only on its own host, so a paired client's claim names none.
      const sid = context.pairedDeviceId === undefined ? params.callerSessionId : undefined
      const caller = sid ? botOfSession(runtime.bots, sid) : null
      const records = runtime.bots.list()
      // A paired client reads each server itself, so only a host's own callers fan out.
      const paired =
        params.allComputers && context.pairedDeviceId === undefined
          ? readPairedBotRosters(runtime).then((rosters) => {
              runtime.pairedBotRosters.remember(rosters, { complete: true })
              return rosters
            })
          : null
      const roster = await runtime.bots.roster()
      if (
        !params.withoutChats &&
        roster.some((rosterEntry) => records.some((record) => record.id === rosterEntry.id))
      ) {
        await runtime.ensureStructuredAgentSessionHost().catch(() => undefined)
      }
      const own: BotRosterEntry[] = []
      for (const rosterEntry of roster) {
        const bot = records.find((record) => record.id === rosterEntry.id)
        let chats: BotRosterEntry['chats'] | null = null
        if (bot && !params.withoutChats) {
          await yieldToEventLoop()
          // Unreadable chats leave the list printing, without that line.
          try {
            chats = botChatsSummary(readBotChatsNow(runtime, bot, caller ? (sid ?? null) : null))
          } catch {
            chats = null
          }
        }
        const entry = chats ? { ...rosterEntry, chats } : rosterEntry
        own.push(entry.id === caller?.id ? { ...entry, self: true as const } : entry)
      }
      const listed = paired ? withPairedBotRosters(own, await paired) : { bots: own }
      // Computers paired to this one, connected now, and the bots each lets this Orca's agents ask:
      // only for this host's own callers, so a paired computer reading it never lists itself.
      const id = paired ? clientAskCallerBotId(runtime, sid ?? params.callerTerminalHandle) : null
      const clients = paired ? connectedClientRosters(runtime, id) : []
      return clients.length > 0 ? { ...listed, clients } : listed
    }
  }),
  BOT_CREATE_METHOD,
  BOT_AGENT_CHOICES_METHOD,
  ...BOT_CHATS_METHODS,
  BOT_ASKS_METHOD,
  ...BOT_CHAT_TREE_METHODS,
  ...BOT_MEMORY_METHODS,
  defineMethod({
    name: 'bots.update',
    permission: 'workspace',
    share: SHARE_BY_BOT,
    params: BotUpdate,
    handler: updateBot
  }),
  defineMethod({
    name: 'bots.skillProjects.scan',
    ...notShared('workspace'),
    params: BotSkillProjectsScan,
    handler: async (params, { runtime }) => {
      const bot = params.botId
        ? runtime.bots.list().find((entry) => entry.id === params.botId)
        : undefined
      const [projects, own] = await Promise.all([
        botSkillProjectViews(params.repoIds, runtime.listRepos()),
        bot ? botOwnSkillsView(botHomeFolder(bot)) : undefined
      ])
      return own ? { projects, own } : { projects }
    }
  }),
  defineMethod({
    name: 'bots.avatar.upload',
    ...notShared('workspace'),
    params: BotAvatarUpload,
    handler: async (params, { runtime }) => ({
      bot: await runtime.bots.setAvatarImage(
        params.botId,
        Buffer.from(params.png, 'base64'),
        params.expectedAvatarRevision,
        params.expectedAvatarEpoch
      )
    })
  }),
  defineMethod({
    name: 'bots.avatar.read',
    permission: 'workspace',
    share: SHARE_BY_BOT,
    params: BotAvatarRead,
    handler: async (params, { runtime }) =>
      params.catalogRevision === undefined
        ? { png: (await runtime.bots.readAvatarImage(params.botId))?.toString('base64') ?? null }
        : runtime.bots.generationRevision(params.botId, params.catalogRevision, params.catalogEpoch)
  }),
  defineMethod({
    name: 'bots.avatar.slackIcon.wanted',
    ...notShared('workspace'),
    params: BotSlackIconWanted,
    handler: (params, { runtime }) => runtime.bots.slackIcons.wanted(params.botId, params.look)
  }),
  defineMethod({
    name: 'bots.avatar.slackIcon.upload',
    ...notShared('workspace'),
    params: BotSlackIconUpload,
    handler: async (params, { runtime }) => ({
      stored: await runtime.bots.slackIcons.store(
        params.botId,
        params.look,
        Buffer.from(params.png, 'base64')
      )
    })
  }),
  defineMethod({
    name: 'bots.activity',
    permission: 'workspace',
    share: SHARE_BY_BOT,
    params: BotActivityRead,
    handler: async (params, context) => ({
      activity:
        (await botShareScopedView(context)?.['bots.activity']()) ??
        (await readSharedBotActivity(context.runtime, params.botId))
    })
  }),
  defineMethod({
    name: 'bots.stop',
    ...notShared('workspace'),
    params: BotStop,
    handler: ({ botId }, { runtime }) => stopBotAgents(runtime, botId)
  }),
  defineMethod({
    name: 'bots.delete',
    ...notShared('workspace'),
    params: BotDelete,
    handler: (params, { runtime }) => deleteBotHandler(params, runtime)
  }),
  ...BOT_KICKOFF_METHODS,
  ...BOT_CHAT_LAUNCH_METHODS
]
