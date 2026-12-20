import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { BotController } from './bot-controller'
import { localBotHomeFilesystem, writeBotHome } from './bot-home'
import { botStructuredSessionWiring } from './bot-structured-session-wiring'
import { HOST_TEST_LOCATION } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'

const tempDirs: string[] = []

export async function removeBotHarnessFixtures(): Promise<void> {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      await rm(dir, { recursive: true, force: true })
    }
  }
}

export async function createBotHarness(initial: Bot) {
  const botsRoot = await mkdtemp(join(tmpdir(), 'orca-bot-follow-'))
  tempDirs.push(botsRoot)
  let savedBot: Bot = { ...initial, folder: initial.id }
  await writeBotHome(localBotHomeFilesystem, join(botsRoot, savedBot.id), savedBot)
  const agentChangedCalls: Bot[] = []
  let flushCount = 0
  const rootCalls: string[] = []
  const store = {
    getBots: () => [savedBot],
    saveBot: (next: Bot) => {
      savedBot = next
    },
    removeBot: () => {},
    getProjectGroups: () => [],
    createProjectGroup: () => ({ id: 'pg', name: 'Bots', hidden: true, createdAt: 0 }),
    getFolderWorkspaces: () => [],
    updateFolderWorkspace: () => {},
    getRepos: () => [],
    getSettings: () => ({}),
    flushPendingOrThrowAsync: async () => {
      flushCount += 1
    }
  }
  const bots = new BotController({
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: narrow RuntimeStore subset for BotController tests.
    getStore: () => store as never,
    notifyBotsWritten: () => {},
    createFolderWorkspace: async () => {
      throw new Error('unused')
    },
    deleteFolderWorkspace: async () => {},
    deleteBotAutomations: async () => {},
    botAgentChanged: (next) => agentChangedCalls.push(next),
    botsRoot: () => botsRoot,
    slackIconsRoot: () => join(botsRoot, 'icons'),
    filesystem: localBotHomeFilesystem
  })
  const rootBySession = new Map<string, string>()
  const wiring = botStructuredSessionWiring({
    store: () => store,
    bots,
    chats: {
      sourcesAfter: async () => ({ places: [], urls: [] }),
      turnRanSince: async () => false
    },
    work: {
      turnNote: async () => null,
      handedOver: () => {},
      turnEnded: () => {}
    },
    lookAround: {
      botOfLook: () => null,
      botOfTidyUp: () => null,
      lookTurnIsQuiet: () => false
    },
    turnReplied: () => {},
    rootOfSession: (id) => {
      rootCalls.push(id)
      return rootBySession.get(id) ?? id
    }
  })
  return {
    botsRoot,
    bots,
    wiring,
    rootBySession,
    rootCalls,
    flushes: () => flushCount,
    agentChangedCalls,
    bot: () => savedBot
  }
}

export function botLocation(folderWorkspaceId: string) {
  return {
    ...HOST_TEST_LOCATION,
    workspaceId: folderWorkspaceKey(folderWorkspaceId),
    workspaceKind: 'folder' as const
  }
}
