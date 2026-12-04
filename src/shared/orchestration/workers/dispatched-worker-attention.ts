import { detectAgentStatusFromTitle } from '../../agent-status/title/agent-title-status'
import type {
  AgentStatusOrchestrationContext,
  AgentStatusState
} from '../../agent-status/contracts/agent-status-types'

import type {
  CoordinatorWorkerNotificationOverride,
  CoordinatorWorkerNotificationSettings,
  NotificationSettings
} from '../../notifications/notification-settings-types'

/** A context with no parent (a coordinator's self-dispatch) is the person's own agent. */
export function reportsToCoordinator(
  orchestration: AgentStatusOrchestrationContext | undefined
): boolean {
  return Boolean(orchestration?.parentPaneKey || orchestration?.parentTerminalHandle)
}

export function coordinatorWorkerDispatchId(
  context: AgentStatusOrchestrationContext | undefined
): string | undefined {
  return reportsToCoordinator(context) ? context?.dispatchId : undefined
}

export function isCoordinatorWorkerNotificationMuted(
  settings: CoordinatorWorkerNotificationSettings | undefined,
  readOrchestration: () => AgentStatusOrchestrationContext | undefined
): boolean {
  if (settings?.muteCoordinatorWorkers === false) {
    return false
  }
  const dispatchId = coordinatorWorkerDispatchId(readOrchestration())
  return (
    dispatchId !== undefined && !settings?.unmutedCoordinatorWorkerDispatchIds?.includes(dispatchId)
  )
}

export function withCoordinatorWorkerNotificationOverride(
  settings: NotificationSettings,
  { dispatchId, unmuted }: CoordinatorWorkerNotificationOverride
): NotificationSettings {
  const overrides = new Set(settings.unmutedCoordinatorWorkerDispatchIds)
  if (unmuted) {
    overrides.add(dispatchId)
  } else {
    overrides.delete(dispatchId)
  }
  return { ...settings, unmutedCoordinatorWorkerDispatchIds: [...overrides] }
}

/** A title waiting for approval outranks the hook row's state, whatever the hooks last said. */
export function withApprovalTitle<State extends AgentStatusState | undefined>(
  agentState: State,
  title: string | null | undefined
): State | 'blocked' {
  return title && detectAgentStatusFromTitle(title) === 'permission' ? 'blocked' : agentState
}
