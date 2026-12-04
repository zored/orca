import type { Translate } from '@/i18n/use-translate'
import { isOpenBotItemStatus } from '../../../../../shared/bots/bot-items'
import { inboxMessage, type InboxRow } from '../inbox/inbox-model'
import {
  agentTreeSessionName,
  agentTreeWorkspaceTitle,
  type AgentTreeNode
} from './agent-tree-model'

export type TreeStatus = 'working' | 'waiting' | 'failed' | 'idle' | 'sleeping' | 'done'

export function treeStatus(row: InboxRow): TreeStatus {
  if (row.sleeping && !row.live) {
    return 'sleeping'
  }
  if (row.waiting || row.status === 'permission' || row.status === 'blocked') {
    return 'waiting'
  }
  switch (row.status) {
    case 'working':
    case 'monitoring':
      return 'working'
    case 'failed':
    case 'interrupted':
      return 'failed'
    case 'waiting':
    case 'done':
      return row.status
    case 'idle':
    case 'item':
    case 'open':
    case 'sign-in':
    case 'unconfirmed':
    case 'unverifiable':
      return 'idle'
  }
}

export function treeStatusLabel(status: TreeStatus, t: Translate): string {
  switch (status) {
    case 'working':
      return t('activity.agentTree.working', 'Working')
    case 'waiting':
      return t('activity.agentTree.waiting', 'Needs me')
    case 'failed':
      return t('activity.agentTree.failed', 'Failed')
    case 'idle':
      return t('activity.agentTree.idle', 'Inactive')
    case 'sleeping':
      return t('activity.agentTree.sleeping', 'Sleeping')
    case 'done':
      return t('activity.agentTree.done', 'Done')
  }
}

export function treeNodeName(node: AgentTreeNode, t: Translate): string {
  switch (node.kind) {
    case 'host':
      return node.place.label
    case 'bot':
      return node.bot.name
    case 'workspace':
      return agentTreeWorkspaceTitle(node.context)
    case 'unowned':
      return t('activity.agentTree.unowned', 'Without coordinator')
    case 'coordinator':
    case 'session':
      return agentTreeSessionName(node.row.title)
    case 'items':
      return t('activity.agentTree.items', 'Items')
    case 'item':
      return `#${node.item.number} ${node.item.title}`
  }
}

export function treeNodeRow(node: AgentTreeNode): InboxRow | undefined {
  return 'row' in node ? node.row : node.kind === 'bot' ? node.home : undefined
}

export function treePreview(row: InboxRow): string {
  return inboxMessage({ tldr: row.lastTldr ?? row.tldr, preview: '' })
}

export function filterAgentTree(
  nodes: readonly AgentTreeNode[],
  filters: {
    query: string
    status: TreeStatus | 'all'
    host: string
    agent: string
    coordinators: boolean
    unread: boolean
    nonempty: boolean
    closedItems: boolean
    since: number | null
  },
  t: Translate
): AgentTreeNode[] {
  const words = filters.query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
  const sessionFilter =
    filters.status !== 'all' ||
    filters.agent !== 'all' ||
    filters.coordinators ||
    filters.unread ||
    filters.since !== null
  const visit = (node: AgentTreeNode, inherited: string): AgentTreeNode[] => {
    const row = treeNodeRow(node)
    const place =
      node.kind === 'host' || node.kind === 'bot'
        ? node.place
        : node.kind === 'workspace'
          ? node.context.place
          : row?.place
    const host = place?.key
    if (host && filters.host !== 'all' && host !== filters.host) {
      return []
    }
    const context = `${inherited} ${treeNodeName(node, t)} ${place?.label ?? ''}`
    const searchable =
      `${context} ${row?.agent ?? ''} ${row ? treePreview(row) : ''}`.toLocaleLowerCase()
    const matches = words.every((word) => searchable.includes(word))
    const children = node.children.flatMap((child) => visit(child, context))
    if (node.kind === 'session' || node.kind === 'coordinator') {
      const visible =
        matches &&
        (filters.agent === 'all' || node.row.agent === filters.agent) &&
        (filters.status === 'all' || treeStatus(node.row) === filters.status) &&
        (!filters.coordinators || node.kind === 'coordinator') &&
        (!filters.unread || node.row.unread === true) &&
        (filters.since === null || node.row.at >= filters.since)
      return visible || children.length ? [{ ...node, children }] : []
    }
    if (node.kind === 'item') {
      return !sessionFilter &&
        matches &&
        (filters.closedItems || isOpenBotItemStatus(node.item.status))
        ? [node]
        : []
    }
    if (node.kind === 'workspace' && filters.nonempty && !children.length) {
      return []
    }
    return children.length || (!sessionFilter && matches) ? [{ ...node, children }] : []
  }
  return nodes.flatMap((node) => visit(node, ''))
}
