import type { AgentChildWorkView } from '../../../../../shared/agent-status/child-work/agent-status-child-work-view'
import type { AgentSessionStatusSummary } from '../../../../../shared/agent-session/agent-session-wire'
import { chatPaneKey } from '../../../../../shared/agent-session/view/chat-pane-address'
import { structuredAgentSessionIdFromTabId } from '../../../../../shared/agent-session/view/structured-agent-session-tab-id'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { RuntimeTerminalSummary } from '../../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type {
  RuntimeWorktreeAgentRow,
  RuntimeWorktreePsSummary
} from '../../../../../shared/worktree/catalog/runtime-worktree-contracts'

import {
  inboxKey,
  inboxPlace,
  turnStatus,
  signalStatus,
  type InboxPlace,
  type InboxRow,
  type InboxSnapshot,
  type InboxSource
} from './inbox-model'

function workspaceProject(workspace?: RuntimeWorktreePsSummary): InboxRow['project'] {
  if (!workspace) {
    return undefined
  }
  const name =
    workspace.workspaceKind === 'folder-workspace' ? workspace.displayName : workspace.repo
  return name ? { id: workspace.repoId, name } : undefined
}

function unreadFrom(row?: RuntimeWorktreeAgentRow): boolean | null {
  const verdict = row?.activity
  return verdict?.listed ? verdict.unread : (verdict?.unread ?? null)
}

function childViews(children: readonly AgentChildWorkView[] = []): InboxRow['children'] {
  return children
    .filter((child) => child.membership === 'live')
    .map((child) => ({
      id: child.id,
      title: child.name || child.description || child.providerId || child.kind,
      state: child.state
    }))
}

function nativeRow(
  place: InboxPlace,
  chat: AgentSessionStatusSummary,
  agent: RuntimeWorktreeAgentRow | undefined,
  workspace: RuntimeWorktreePsSummary | undefined
): InboxRow {
  const paneKey = chatPaneKey(chat.sessionId)
  const approval = Boolean(chat.awaitsApproval)
  const question = Boolean(chat.awaitsBlockingQuestion || chat.awaitsAnswer)
  const tldr = chat.status === 'idle' ? chat.turnTldr : undefined
  const signal = signalStatus(tldr)
  const waiting = approval || question || signal === 'waiting'
  const children = chat.children
    ? childViews(chat.children)
    : (chat.backgroundTasks ?? [])
        .filter((task) => task.state !== 'done')
        .map((task) => ({
          id: task.id,
          title: task.name || task.description || task.kind,
          state: task.state ?? 'working'
        }))
  const status = approval
    ? 'permission'
    : question
      ? 'waiting'
      : chat.status === 'attention'
        ? 'blocked'
        : chat.status === 'working'
          ? 'working'
          : (signal ?? (children.length > 0 ? 'monitoring' : turnStatus(chat.turnOutcome)))
  return {
    key: inboxKey(place, 'chat', chat.sessionId),
    place,
    title:
      chat.conversationName ||
      agent?.conversationName ||
      agent?.taskTitle ||
      (agent?.activity?.listed ? agent.activity.title : '') ||
      chat.agent,
    project: workspaceProject(workspace),
    branch: workspace?.branch,
    at: chat.updatedAt,
    activityAt: chat.statusStartedAt ?? chat.updatedAt,
    status,
    waiting,
    unread: unreadFrom(agent),
    tldr,
    agent: chat.agent,
    live: Boolean(chat.hostExecutionOwned),
    sleeping: chat.sleptAt !== undefined,
    lastTldr: chat.turnTldr,
    sessionAddress: agent?.orcaSessionId ?? chat.sessionId,
    preview:
      chat.awaitsApproval?.input ||
      chat.awaitsApproval?.tool ||
      chat.awaitsBlockingQuestion?.text ||
      chat.awaitsQuestion?.text ||
      tldr ||
      chat.lastAssistantMessage ||
      chat.latestPrompt,
    children,
    completed:
      status === 'done' && chat.turnOutcome === 'success' && !waiting && children.length === 0,
    destination: { kind: 'chat', workspaceId: chat.workspaceId, sessionId: chat.sessionId },
    readPaneKey: paneKey,
    ...(agent?.parentPaneKey ? { parentKey: agent.parentPaneKey } : {})
  }
}

function terminalAgentRow(
  place: InboxPlace,
  workspace: RuntimeWorktreePsSummary,
  agent: RuntimeWorktreeAgentRow,
  terminal?: RuntimeTerminalSummary
): InboxRow {
  const lead = agent.mainAgent ?? agent
  const approval =
    agent.agentWait?.reason === 'agent-approval-prompt' ||
    agent.agentWait?.source === 'hook' ||
    agent.agentWait?.source === 'title'
  const waiting = Boolean(agent.agentWait) || agent.state === 'waiting'
  const tldr =
    lead.state === 'done' && agent.mainAgent?.outcome === 'success' ? agent.turnTldr : undefined
  const signal = signalStatus(tldr)
  const status = approval
    ? 'permission'
    : waiting
      ? 'waiting'
      : (signal ??
        (agent.activity?.listed
          ? agent.activity.status
          : agent.state === 'done'
            ? turnStatus(agent.mainAgent?.outcome)
            : (agent.workingMode ?? agent.state)))
  const children = childViews(agent.children)
  return {
    key: inboxKey(place, 'terminal', agent.paneKey),
    place,
    title:
      agent.conversationName ||
      (agent.activity?.listed ? agent.activity.title : '') ||
      terminal?.paneTitle ||
      agent.displayName ||
      agent.taskTitle ||
      terminal?.title ||
      agent.agentType ||
      workspace.displayName,
    project: workspaceProject(workspace),
    branch: workspace.branch || terminal?.branch,
    at: Math.max(agent.updatedAt, terminal?.lastOutputAt ?? 0),
    activityAt: agent.updatedAt,
    status,
    waiting: waiting || signal === 'waiting',
    unread: unreadFrom(agent),
    tldr,
    agent: agent.agentType,
    live: Boolean(agent.structuredHostOwned || agent.hasLivePty || terminal?.connected),
    lastTldr: agent.turnTldr,
    sessionAddress: agent.orcaSessionId ?? agent.address,
    preview: tldr || agent.lastAssistantMessage || agent.prompt || terminal?.preview || '',
    completed:
      status === 'done' &&
      lead.state === 'done' &&
      agent.mainAgent?.outcome === 'success' &&
      !waiting &&
      children.length === 0 &&
      !agent.subagents?.length &&
      agent.subagentObservation !== 'unverifiable',
    children,
    destination: {
      kind: 'terminal',
      workspaceId: workspace.worktreeId,
      paneKey: agent.paneKey,
      handle: terminal?.handle
    },
    readPaneKey: agent.paneKey,
    ...(agent.parentPaneKey ? { parentKey: agent.parentPaneKey } : {})
  }
}

function terminalRow(
  place: InboxPlace,
  terminal: RuntimeTerminalSummary,
  workspace: RuntimeWorktreePsSummary | undefined,
  paneKey: string
): InboxRow {
  const cleanExit = terminal.exitCause?.kind === 'exited' && terminal.exitCause.exitCode === 0
  return {
    key: inboxKey(place, 'terminal', paneKey),
    place,
    title: terminal.paneTitle || terminal.title || workspace?.displayName || 'Terminal',
    project: workspaceProject(workspace),
    branch: workspace?.branch || terminal.branch,
    at: terminal.lastOutputAt ?? 0,
    activityAt: terminal.lastOutputAt ?? 0,
    status: terminal.connected
      ? terminal.verdict === 'unverifiable'
        ? 'unverifiable'
        : 'open'
      : cleanExit
        ? 'done'
        : 'unverifiable',
    waiting: false,
    unread: null,
    preview: terminal.preview,
    children: [],
    completed: !terminal.connected && cleanExit,
    destination: {
      kind: 'terminal',
      workspaceId: terminal.worktreeId,
      paneKey,
      handle: terminal.handle
    }
  }
}

export function snapshotInboxRows(
  source: InboxSource,
  snapshot: InboxSnapshot,
  labelOf: (hostId: ExecutionHostId) => string
): InboxRow[] {
  const rows = new Map<string, InboxRow>()
  const workspaces = new Map<string, RuntimeWorktreePsSummary>()
  const agents = new Map<string, RuntimeWorktreeAgentRow>()
  const terminals = new Map<string, { terminal: RuntimeTerminalSummary; paneKey: string }>()
  const placeOf = (hostId: ExecutionHostId | undefined) => inboxPlace(source, hostId, labelOf)
  for (const terminal of snapshot.terminals?.terminals ?? []) {
    const place = placeOf(terminal.executionHostId)
    const paneKey =
      terminal.recordedPaneKey ||
      (terminal.tabId && terminal.leafId ? `${terminal.tabId}:${terminal.leafId}` : terminal.handle)
    const key = inboxKey(place, 'terminal', paneKey)
    const previous = terminals.get(key)?.terminal
    if (
      !previous ||
      (terminal.connected && !previous.connected) ||
      (terminal.connected === previous.connected &&
        (terminal.lastOutputAt ?? 0) > (previous.lastOutputAt ?? 0))
    ) {
      terminals.set(key, { terminal, paneKey })
    }
  }
  for (const workspace of snapshot.workspaces?.worktrees ?? []) {
    const place = placeOf(workspace.hostId)
    workspaces.set(inboxKey(place, 'workspace', workspace.worktreeId), workspace)
    for (const agent of workspace.agents) {
      const tabId = parsePaneKey(agent.paneKey)?.tabId
      const sessionId = tabId ? structuredAgentSessionIdFromTabId(tabId) : null
      const pane = inboxKey(place, 'terminal', agent.paneKey)
      agents.set(pane, agent)
      if (!sessionId) {
        rows.set(pane, terminalAgentRow(place, workspace, agent, terminals.get(pane)?.terminal))
      } else if (!snapshot.chats?.has(sessionId)) {
        const view = terminalAgentRow(place, workspace, agent)
        const key = inboxKey(place, 'chat', sessionId)
        rows.set(key, {
          ...view,
          key,
          waiting: false,
          completed: false,
          destination: { kind: 'chat', workspaceId: workspace.worktreeId, sessionId }
        })
      }
    }
  }
  for (const chat of snapshot.chats?.values() ?? []) {
    const workspace = workspaces.get(inboxKey(source, 'workspace', chat.workspaceId))
    const agent = agents.get(inboxKey(source, 'terminal', chatPaneKey(chat.sessionId)))
    const row = nativeRow(source, chat, agent, workspace)
    rows.set(row.key, row)
  }
  for (const [key, { terminal, paneKey }] of terminals) {
    if (rows.has(key) || agents.has(key)) {
      continue
    }
    const place = placeOf(terminal.executionHostId)
    rows.set(
      key,
      terminalRow(
        place,
        terminal,
        workspaces.get(inboxKey(place, 'workspace', terminal.worktreeId)),
        paneKey
      )
    )
  }
  return [...rows.values()]
}
