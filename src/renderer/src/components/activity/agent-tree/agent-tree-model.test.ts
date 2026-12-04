import { describe, expect, it } from 'vitest'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/bot-items'
import { inboxKey, type InboxPlace, type InboxRow } from '../inbox/inbox-model'
import {
  agentTreeCanDismiss,
  agentTreeSessionName,
  buildAgentTree,
  pruneAgentTree,
  type AgentTreeNode,
  type TreeWorkspace
} from './agent-tree-model'

const local: InboxPlace = { key: 'local', hostId: 'local', label: 'Mac', target: { kind: 'local' } }
const remote: InboxPlace = {
  key: 'runtime:paired',
  hostId: 'runtime:paired',
  label: 'PL',
  target: { kind: 'environment', environmentId: 'paired' }
}

function bot(name: string, home: string): Bot {
  return {
    id: name,
    name,
    hostId: 'local',
    folderWorkspaceId: name,
    chatSessionId: home,
    folder: name,
    agent: 'codex',
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    createdAt: 0,
    updatedAt: 0
  }
}

function chat(
  place: InboxPlace,
  id: string,
  workspaceId: string,
  title: string,
  parentKey?: string
): InboxRow {
  return {
    key: inboxKey(place, 'chat', id),
    place,
    title,
    at: 0,
    activityAt: 0,
    status: 'idle',
    waiting: false,
    unread: false,
    preview: '',
    completed: false,
    children: [],
    agent: 'codex',
    destination: { kind: 'chat', workspaceId, sessionId: id },
    readPaneKey: id,
    parentKey
  }
}

function workspace(place: InboxPlace, worktreeId: string): TreeWorkspace {
  return {
    place,
    workspace: {
      worktreeId,
      repo: 'orca',
      repoId: 'orca-id',
      displayName: 'robbo',
      branch: 'robbo',
      isArchived: false,
      parentWorktreeId: null
    }
  }
}

function shape(nodes: readonly AgentTreeNode[]): unknown {
  return nodes.map((node) => [
    node.kind,
    node.kind === 'bot'
      ? node.bot.name
      : 'row' in node
        ? node.row.title
        : node.kind === 'item'
          ? node.item.title
          : undefined,
    shape(node.children)
  ])
}

describe('Agent Tree projection', () => {
  it('folds Home, orders coordinators and puts Items after workspace groups without merging hosts', () => {
    const home = chat(local, 'home', 'folder:orca', 'Home · Orca')
    const coord = chat(local, 'coord', 'checkout', '#orca local coordinator')
    const rows = [
      home,
      chat(local, 'standalone', 'checkout', 'Standalone'),
      chat(local, 'work', 'checkout', 'Worker', 'coord'),
      coord,
      chat(remote, 'home', 'checkout', 'Remote chat', 'coord')
    ]
    const bots = [bot('king', 'king-home'), bot('orca', 'home')]
    const item: BotItem = {
      uid: 'ticket',
      number: 1,
      owner: { botId: 'orca', name: 'orca' },
      title: 'Ship',
      status: 'planned',
      chat: { id: 'home', kind: 'chat', title: null },
      createdAt: 0,
      lastActivityAt: 0,
      updatedAt: 0,
      version: 1,
      lastEventId: 'new',
      othersLastEventId: 'new',
      closedAt: null,
      closeNote: null,
      description: null,
      doneMeans: null,
      links: [],
      madeBy: null,
      question: null,
      wait: null,
      snoozedUntil: null
    }
    const roots = buildAgentTree({
      places: [local, remote],
      rows,
      bots,
      workspaces: [workspace(local, 'checkout'), workspace(remote, 'checkout')],
      items: new Map([[inboxKey(local, 'bot', 'orca'), [item]]])
    })
    expect(shape(roots)).toEqual([
      [
        'bot',
        'king',
        [
          [
            'bot',
            'orca',
            [
              [
                'workspace',
                undefined,
                [
                  ['coordinator', '#orca local coordinator', [['session', 'Worker', []]]],
                  ['session', 'Standalone', []]
                ]
              ],
              ['items', undefined, [['item', 'Ship', []]]]
            ]
          ],
          ['items', undefined, []]
        ]
      ],
      ['host', undefined, [['workspace', undefined, [['session', 'Remote chat', []]]]]]
    ])
    expect(roots[0].children[0]).toMatchObject({ home, bot: { name: 'orca' } })
    expect(agentTreeSessionName('Коорд. #orca local coordinator')).toBe('orca')
    expect(agentTreeSessionName('Home · Orca')).toBe('Orca')
  })

  it('allows dismissing a workspace only after its last actual session closes', () => {
    const session = chat(local, 'draft', 'checkout', 'Draft')
    const roots = buildAgentTree({
      places: [local],
      bots: [],
      workspaces: [workspace(local, 'checkout')],
      rows: [session],
      items: new Map()
    })
    const group = roots[0].children[0]
    expect(agentTreeCanDismiss(group)).toBe(false)
    expect(pruneAgentTree(roots, new Set(), new Set([group.id]))[0].children).toHaveLength(1)
    const closed = new Set([session.key])
    const empty = pruneAgentTree(roots, closed, new Set())[0].children[0]
    expect(agentTreeCanDismiss(empty)).toBe(true)
    expect(pruneAgentTree(roots, closed, new Set([group.id]))[0].children).toEqual([])
  })
})
