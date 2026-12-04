import type { AgentType } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { AgentTurnOutcome } from '../../../../../shared/agent-status/lifecycle/agent-turn-outcome'
import type { AgentListStatus } from '../../../../../shared/agent-status/presentation/agent-list-status'
import type { AgentSessionStatusSummary } from '../../../../../shared/agent-session/agent-session-wire'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { RuntimeTerminalListResult } from '../../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type { RuntimeWorktreePsResult } from '../../../../../shared/worktree/catalog/runtime-worktree-contracts'
export type InboxPlace = {
  key: string
  label: string
  hostId: ExecutionHostId
  target: RuntimeClientTarget
}

export type InboxSource = InboxPlace & { revision: number }
export type InboxCoverage = 'loading' | 'live' | 'partial' | 'offline' | 'stale'
export type InboxSnapshot = {
  workspaces?: RuntimeWorktreePsResult
  terminals?: RuntimeTerminalListResult
  chats?: ReadonlyMap<string, AgentSessionStatusSummary>
}

export type InboxDestination =
  | { kind: 'chat'; workspaceId: string; sessionId: string }
  | { kind: 'terminal'; workspaceId: string; paneKey: string; handle?: string }
  | { kind: 'bot'; open: () => void | Promise<unknown> }

export type InboxRow = {
  key: string
  place: InboxPlace
  title: string
  project?: { id?: string; name: string }
  branch?: string
  at: number
  activityAt: number
  status: AgentListStatus | 'item' | 'sign-in' | 'open'
  waiting: boolean
  unread: boolean | null
  tldr?: string
  preview: string
  completed: boolean
  children: readonly { id: string; title: string; state: string }[]
  destination: InboxDestination
  readPaneKey?: string
  parentKey?: string
  agent?: AgentType | null
  live?: boolean
  sleeping?: boolean
  lastTldr?: string
  sessionAddress?: string
}

export function inboxKey(place: InboxPlace, kind: string, id: string): string {
  return JSON.stringify([place.key, kind, id])
}

export function inboxPlace(
  source: InboxSource,
  hostId: ExecutionHostId | undefined,
  labelOf: (hostId: ExecutionHostId) => string
): InboxPlace {
  if (!hostId || hostId === 'local' || hostId === source.hostId) {
    return source
  }
  return {
    key: source.target.kind === 'local' ? hostId : JSON.stringify([source.key, hostId]),
    label:
      source.target.kind === 'local' ? labelOf(hostId) : `${source.label} · ${labelOf(hostId)}`,
    hostId,
    target: source.target
  }
}

export function inboxMessage(row: Pick<InboxRow, 'tldr' | 'preview'>): string {
  return (row.tldr ?? row.preview).replace(/^\s*(?:\*\*tldr:\*\*|\*\*tldr\*\*:|tldr:)\s*/i, '')
}

export function visibleInboxRows(
  rows: readonly InboxRow[],
  {
    archive,
    needsMe,
    unreadOnly,
    showWorking = false,
    host,
    query
  }: {
    archive: boolean
    needsMe: boolean
    unreadOnly: boolean
    showWorking?: boolean
    host: string | null
    query: string
  },
  marks: { archived: (row: InboxRow) => boolean; unread: (row: InboxRow) => boolean | null }
): { visible: InboxRow[]; hiddenWorking: number } {
  const search = query.trim().toLocaleLowerCase()
  let hiddenWorking = 0
  const visible = rows
    .filter(
      (row) =>
        marks.archived(row) === archive &&
        (!needsMe || row.waiting) &&
        (!unreadOnly || marks.unread(row) === true) &&
        (host === null || row.place.key === host) &&
        (!search ||
          [row.title, row.project?.name ?? '', row.branch ?? '', inboxMessage(row)].some((text) =>
            text.toLocaleLowerCase().includes(search)
          ))
    )
    .filter((row) => {
      if (showWorking || row.status !== 'working') {
        return true
      }
      hiddenWorking += 1
      return false
    })
    .sort((a, b) => b.at - a.at || a.key.localeCompare(b.key))
  return { visible, hiddenWorking }
}

export function inboxRowVersion(row: InboxRow): string {
  return JSON.stringify([row.activityAt, row.status, row.waiting, row.children.length])
}

export function turnStatus(outcome: AgentTurnOutcome | undefined): AgentListStatus {
  switch (outcome) {
    case 'success':
      return 'done'
    case 'failure':
      return 'failed'
    case 'cancellation':
    case 'interruption':
      return 'interrupted'
    case 'unconfirmed':
      return 'unconfirmed'
    case 'superseded':
    case undefined:
      return 'idle'
  }
}

export function signalStatus(signal: string | undefined): AgentListStatus | undefined {
  switch (signal?.match(/^\*\*TLDR:\*\*\s+(✅|⏳|⛔|❓)/u)?.[1]) {
    case '✅':
      return 'done'
    case '⏳':
      return 'monitoring'
    case '⛔':
      return 'blocked'
    case '❓':
      return 'waiting'
    case undefined:
    default:
      return undefined
  }
}
