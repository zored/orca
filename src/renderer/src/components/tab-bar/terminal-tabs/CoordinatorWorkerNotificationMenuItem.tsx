import { Bell, BellOff } from 'lucide-react'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { workspaceOwnerKeys } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import { canonicalOrchestrationForRow } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { resolveNotificationTabOwner } from '@/attention/notification-subject-owner'
import { chatPaneKey } from '../../../../../shared/agent-session/view/chat-pane-address'
import {
  coordinatorWorkerDispatchId,
  withCoordinatorWorkerNotificationOverride
} from '../../../../../shared/orchestration/workers/dispatched-worker-attention'

export function CoordinatorWorkerNotificationMenuItem({
  sessionId,
  worktreeId,
  tabId
}: {
  sessionId: string
  worktreeId: string
  tabId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const paneKey = chatPaneKey(sessionId)
  const dispatchId = useAppStoreFields(
    [
      ...workspaceOwnerKeys,
      'unifiedTabsByWorktree',
      'tabsByWorktree',
      'ptyIdsByTabId',
      'runtimeAgentOrchestrationByPaneKey',
      'remoteAgentOrchestrationByHost'
    ],
    (state) => coordinatorWorkerDispatchId(canonicalOrchestrationForRow(state, paneKey))
  )
  const notifications = useAppStoreKey('settings', (settings) => settings?.notifications)
  if (!dispatchId || !notifications || notifications.muteCoordinatorWorkers === false) {
    return null
  }
  const currentlyUnmuted =
    notifications.unmutedCoordinatorWorkerDispatchIds?.includes(dispatchId) ?? false
  const Icon = currentlyUnmuted ? BellOff : Bell

  async function toggle(dispatch: string, unmuted: boolean): Promise<void> {
    const state = useAppStore.getState()
    const worker = state.unifiedTabsByWorktree[worktreeId]?.find((tab) => tab.id === tabId)
    if (
      !worker ||
      coordinatorWorkerDispatchId(canonicalOrchestrationForRow(state, paneKey)) !== dispatch
    ) {
      return
    }
    const owner = resolveNotificationTabOwner(state, worker)
    if (owner?.runtimeEnvironmentId) {
      await callRuntimeRpc(
        { kind: 'environment', environmentId: owner.runtimeEnvironmentId },
        'settings.update',
        { hostNotifications: { coordinatorWorkerOverride: { dispatchId: dispatch, unmuted } } }
      )
    }
    const current = useAppStore.getState().settings?.notifications
    if (!current) {
      return
    }
    await state.updateSettingsOrThrow({
      notifications: withCoordinatorWorkerNotificationOverride(current, {
        dispatchId: dispatch,
        unmuted
      })
    })
  }

  return (
    <ContextMenuItem
      onSelect={() => {
        void toggle(dispatchId, !currentlyUnmuted).catch((error: unknown) => {
          console.error('Failed to update worker notifications:', error)
          toast.error(
            t('settings.notifications.workerMuteFailed', 'Could not update worker notifications')
          )
        })
      }}
    >
      <Icon className="size-3.5 shrink-0" />
      {currentlyUnmuted
        ? t('settings.notifications.muteThisWorker', 'Mute this worker')
        : t('settings.notifications.unmuteThisWorker', 'Notify for this worker')}
    </ContextMenuItem>
  )
}
