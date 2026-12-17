import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export function workerNotificationSearchEntry() {
  return {
    title: translate(
      'settings.notifications.muteCoordinatorWorkers',
      'Mute coordinator-launched workers'
    ),
    description: translate(
      'settings.notifications.muteCoordinatorWorkersDescription',
      'Worker alerts and unread badges stay quiet. You can enable alerts from a worker chat’s tab menu.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.notifications.search.worker', 'worker'),
      ...translateSearchKeyword('settings.notifications.search.coordinator', 'coordinator'),
      ...translateSearchKeyword('settings.notifications.search.orchestration', 'orchestration')
    ]
  }
}
