import { getDefaultNotificationSettings } from '../../../../shared/notifications/notification-settings-defaults'
import type {
  HostNotificationSettings,
  HostNotificationSettingsUpdate,
  NotificationSettings
} from '../../../../shared/notifications/notification-settings-types'
import { withCoordinatorWorkerNotificationOverride } from '../../../../shared/orchestration/workers/dispatched-worker-attention'

export function projectHostNotificationSettings(
  settings: NotificationSettings = getDefaultNotificationSettings()
): HostNotificationSettings {
  const { enabled, agentTaskComplete, agentNeedsInput, terminalBell } = settings
  return {
    enabled,
    agentTaskComplete,
    agentNeedsInput,
    terminalBell,
    muteCoordinatorWorkers: settings.muteCoordinatorWorkers !== false
  }
}

export function updateHostNotificationSettings(
  { coordinatorWorkerOverride, ...updates }: HostNotificationSettingsUpdate,
  settings: NotificationSettings = getDefaultNotificationSettings()
): NotificationSettings {
  const next = { ...settings, ...updates }
  return coordinatorWorkerOverride
    ? withCoordinatorWorkerNotificationOverride(next, coordinatorWorkerOverride)
    : next
}
