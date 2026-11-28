import { useAppStore } from '@/store'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { openDesktopStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { refreshWebRuntimeSessionTabsSnapshot } from '@/runtime/web-session-tabs-sync/inventory/web-runtime-session-snapshot'
import { sleepCompletedAgentPane } from '@/lib/agent-session/hibernation/agent-hibernation-coordinator'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import { findKnownWorktreeById } from '@/store/slices/worktrees/listing/detected-worktree-meta'
import type { InboxRow } from './inbox-model'

export async function openInboxRow(row: InboxRow): Promise<boolean> {
  const { destination, place } = row
  switch (destination.kind) {
    case 'bot':
      return (await destination.open()) !== false
    case 'chat': {
      const { workspaceId, sessionId } = destination
      const result = await openDesktopStructuredSession(
        { kind: 'history', structuredSession: { workspaceId, sessionId } },
        { target: place.target, retry: 'open' }
      )
      return result.kind === 'opened'
    }
    case 'terminal': {
      const { workspaceId, paneKey } = destination
      const pane = parsePaneKey(paneKey)
      if (!pane) {
        return false
      }
      if (place.target.kind === 'environment') {
        await refreshWebRuntimeSessionTabsSnapshot(place.target.environmentId, workspaceId, {
          errorMode: 'throw'
        })
      }
      return revealTerminalPane({ worktreeId: workspaceId, executionHostId: place.hostId, ...pane })
    }
  }
}

export async function acknowledgeInboxRow(row: InboxRow, read: boolean): Promise<void> {
  if (!row.readPaneKey) {
    return
  }
  if (row.place.target.kind === 'local') {
    const state = useAppStore.getState()
    if (read) {
      state.acknowledgeAgents([row.readPaneKey], undefined, 'explicit')
    } else {
      state.unacknowledgeAgents([row.readPaneKey])
    }
    return
  }
  await callRuntimeRpc(row.place.target, 'agentActivity.setRead', {
    paneKeys: [row.readPaneKey],
    read
  })
}

export function canSleepInboxRow(row: InboxRow): boolean {
  if (row.destination.kind !== 'terminal' || !row.completed || !row.readPaneKey) {
    return false
  }
  const state = useAppStore.getState()
  return (
    state.settings?.experimentalAgentHibernation === true &&
    Boolean(
      findKnownWorktreeById(state, row.destination.workspaceId, row.place.hostId) &&
      state.agentStatusByPaneKey.has(row.readPaneKey)
    )
  )
}

export function sleepInboxRow(row: InboxRow): Promise<boolean> {
  return row.destination.kind === 'terminal' && row.readPaneKey && canSleepInboxRow(row)
    ? sleepCompletedAgentPane(row.destination.workspaceId, row.readPaneKey)
    : Promise.resolve(false)
}
