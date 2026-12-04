import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/bot-items'
import type { RuntimeWorktreePsSummary } from '../../../../../shared/worktree/catalog/runtime-worktree-contracts'
import {
  folderWorkspaceKey,
  normalizeWorkspaceSessionKeyToWorkspaceId
} from '../../../../../shared/workspace/identity/workspace-scope'
import { inboxKey, type InboxPlace, type InboxRow } from '../inbox/inbox-model'

export type TreeWorkspace = {
  place: InboxPlace
  workspace: Pick<
    RuntimeWorktreePsSummary,
    | 'worktreeId'
    | 'repoId'
    | 'repo'
    | 'displayName'
    | 'branch'
    | 'isArchived'
    | 'workspaceKind'
    | 'parentWorktreeId'
    | 'workspaceLineage'
  >
}

type TreeLeaf =
  | { kind: 'session' | 'coordinator'; row: InboxRow }
  | { kind: 'item'; item: BotItem; bot: Bot }

type TreeGroup =
  | { kind: 'host'; place: InboxPlace }
  | { kind: 'bot'; bot: Bot; place: InboxPlace; home?: InboxRow; root: boolean }
  | { kind: 'workspace'; context: TreeWorkspace }
  | { kind: 'unowned' }
  | { kind: 'items'; bot: Bot }

export type AgentTreeNode = (TreeLeaf | TreeGroup) & { id: string; children: AgentTreeNode[] }

export function agentTreeCanDismiss(node: AgentTreeNode): boolean {
  return (
    node.children.length === 0 &&
    (node.kind === 'workspace' ||
      node.kind === 'unowned' ||
      node.kind === 'items' ||
      (node.kind === 'bot' && !node.root))
  )
}

export function agentTreeSessionName(name: string): string {
  const clean = name.replace(/^(?:Коорд\.\s+|Home(?:\s*·\s*|\s+))/u, '')
  const heading = clean.match(/^#(\S+)\s+\S+\s+(.+)$/)
  return heading ? (heading[2] === 'coordinator' ? heading[1] : heading[2]) : clean
}

function node<T extends TreeLeaf | TreeGroup>(
  id: string,
  value: T
): T & { id: string; children: AgentTreeNode[] } {
  return { ...value, id, children: [] }
}

export function buildAgentTree({
  places,
  bots,
  workspaces,
  rows,
  items
}: {
  places: readonly InboxPlace[]
  bots: readonly Bot[]
  workspaces: readonly TreeWorkspace[]
  rows: readonly InboxRow[]
  items: ReadonlyMap<string, readonly BotItem[]>
}): AgentTreeNode[] {
  const hosts = new Map(
    places.map((place) => [place.key, node(place.key, { kind: 'host', place })])
  )
  const topByHost = new Map<string, AgentTreeNode>(hosts)
  const placeByHost = new Map(
    places.filter((place) => place.key === place.hostId).map((place) => [place.hostId, place])
  )
  const homeByWorkspace = new Map<string, ReturnType<typeof makeBotNode>>()
  const homeBySession = new Map<string, ReturnType<typeof makeBotNode>>()
  const botsByPlace = new Map<string, ReturnType<typeof makeBotNode>[]>()
  function makeBotNode(place: InboxPlace, bot: Bot) {
    return node<Extract<TreeGroup, { kind: 'bot' }>>(inboxKey(place, 'bot', bot.id), {
      kind: 'bot',
      bot,
      place,
      root: bot.name.toLowerCase() === 'king'
    })
  }
  for (const bot of bots) {
    const place = placeByHost.get(bot.hostId)
    if (!place) {
      continue
    }
    const botNode = makeBotNode(place, bot)
    const siblings = botsByPlace.get(place.key) ?? []
    siblings.push(botNode)
    botsByPlace.set(place.key, siblings)
    homeByWorkspace.set(
      inboxKey(place, 'workspace', folderWorkspaceKey(bot.folderWorkspaceId)),
      botNode
    )
    if (bot.chatSessionId) {
      homeBySession.set(inboxKey(place, 'chat', bot.chatSessionId), botNode)
    }
  }
  for (const [key, host] of hosts) {
    const siblings = botsByPlace.get(key) ?? []
    const king = siblings.find((bot) => bot.root)
    const top = king ?? host
    top.children.push(...siblings.filter((bot) => bot !== king))
    topByHost.set(key, top)
  }

  const contexts = new Map(
    workspaces.map((context) => [
      inboxKey(context.place, 'workspace', context.workspace.worktreeId),
      context
    ])
  )
  const groups = new Map<string, AgentTreeNode>()
  const loose = new Map<string, AgentTreeNode>()
  for (const [key, context] of contexts) {
    const { place, workspace } = context
    if (workspace.isArchived || homeByWorkspace.has(key)) {
      continue
    }
    const seen = new Set<string>([key])
    let ancestor: TreeWorkspace | undefined = context
    let owner: AgentTreeNode | undefined
    while (ancestor) {
      const record: TreeWorkspace['workspace'] = ancestor.workspace
      const parentKey = record.workspaceLineage?.parentWorkspaceKey
      const parentId = parentKey
        ? normalizeWorkspaceSessionKeyToWorkspaceId(parentKey)
        : record.parentWorktreeId
      if (!parentId) {
        break
      }
      const parent = inboxKey(place, 'workspace', parentId)
      if (seen.has(parent)) {
        break
      }
      seen.add(parent)
      owner = homeByWorkspace.get(parent)
      if (owner) {
        break
      }
      ancestor = contexts.get(parent)
    }
    const siblings = botsByPlace.get(place.key) ?? []
    const mapped = siblings.filter(({ bot }) => bot.skillProjects?.includes(workspace.repoId))
    owner ??=
      mapped.length === 1
        ? mapped[0]
        : siblings.find(({ bot }) => bot.name.toLowerCase() === workspace.repo.toLowerCase())
    const group = node(key, { kind: 'workspace', context })
    const parent = owner ?? topByHost.get(place.key)
    if (parent) {
      groups.set(key, group)
      parent.children.push(group)
    }
  }

  const sessions = new Map<
    string,
    {
      group: AgentTreeNode
      session: Extract<TreeLeaf, { row: InboxRow }> & { id: string; children: AgentTreeNode[] }
    }
  >()
  const parentKeys = new Set(
    rows.flatMap((row) => (row.parentKey ? [inboxKey(row.place, 'pane', row.parentKey)] : []))
  )
  for (const row of rows) {
    if (row.destination.kind === 'bot' || (row.destination.kind === 'terminal' && !row.agent)) {
      continue
    }
    const top = topByHost.get(row.place.key)
    if (!top) {
      continue
    }
    const home = homeBySession.get(row.key)
    if (
      home &&
      row.destination.kind === 'chat' &&
      row.destination.workspaceId === folderWorkspaceKey(home.bot.folderWorkspaceId)
    ) {
      home.home = row
      continue
    }
    const key = inboxKey(row.place, 'workspace', row.destination.workspaceId)
    if (contexts.get(key)?.workspace.isArchived) {
      continue
    }
    let group = homeByWorkspace.get(key) ?? groups.get(key)
    if (!group) {
      group = loose.get(row.place.key)
      if (!group) {
        group = node(inboxKey(row.place, 'unowned', ''), { kind: 'unowned' })
        loose.set(row.place.key, group)
        top.children.push(group)
      }
    }
    const pane = inboxKey(row.place, 'pane', row.readPaneKey ?? row.key)
    const coordinator = /^#\S+\s+\S+\s+\S|^Коорд\.\s/u.test(row.title) || parentKeys.has(pane)
    sessions.set(pane, {
      group,
      session: node(row.key, { kind: coordinator ? 'coordinator' : 'session', row })
    })
  }
  for (const { group, session } of sessions.values()) {
    const { row } = session
    const parent = row.parentKey
      ? sessions.get(inboxKey(row.place, 'pane', row.parentKey))
      : undefined
    if (
      session.kind !== 'coordinator' &&
      parent?.group === group &&
      parent.session.kind === 'coordinator'
    ) {
      parent.session.children.push(session)
    } else {
      group.children.push(session)
    }
  }
  for (const group of new Set([...sessions.values()].map((session) => session.group))) {
    group.children.sort(
      (a, b) => Number(b.kind === 'coordinator') - Number(a.kind === 'coordinator')
    )
  }
  for (const siblings of botsByPlace.values()) {
    for (const botNode of siblings) {
      const list = node(JSON.stringify([botNode.id, 'items']), { kind: 'items', bot: botNode.bot })
      for (const item of items.get(botNode.id) ?? []) {
        list.children.push(
          node(JSON.stringify([list.id, item.uid]), { kind: 'item', bot: botNode.bot, item })
        )
      }
      botNode.children.push(list)
    }
  }
  return [...topByHost.values()]
}

export function agentTreeWorkspaceTitle({ workspace }: TreeWorkspace): string {
  if (workspace.workspaceKind === 'folder-workspace') {
    return workspace.displayName
  }
  return [workspace.repo, workspace.displayName || workspace.branch]
    .filter((part, index, parts) => part && parts.indexOf(part) === index)
    .join(' › ')
}

export function pruneAgentTree(
  nodes: readonly AgentTreeNode[],
  closed: ReadonlySet<string>,
  dismissed: ReadonlySet<string>
): AgentTreeNode[] {
  return nodes.flatMap((node) => {
    const children = pruneAgentTree(node.children, closed, dismissed)
    if (closed.has(node.id)) {
      return children
    }
    const next = { ...node, children }
    return dismissed.has(node.id) && agentTreeCanDismiss(next) ? [] : [next]
  })
}
