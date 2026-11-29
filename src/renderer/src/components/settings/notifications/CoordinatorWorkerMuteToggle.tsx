import { BellOff } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { NotificationSettingToggle } from './NotificationSettingToggle'

export function CoordinatorWorkerMuteToggle({
  checked,
  disabled,
  onToggle
}: {
  checked: boolean
  disabled?: boolean
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <NotificationSettingToggle
      icon={<BellOff className="size-4" />}
      label={t(
        'settings.notifications.muteCoordinatorWorkers',
        'Mute coordinator-launched workers'
      )}
      description={t(
        'settings.notifications.muteCoordinatorWorkersDescription',
        'Worker alerts and unread badges stay quiet. You can enable alerts from a worker chat’s tab menu.'
      )}
      checked={checked}
      disabled={disabled}
      onToggle={onToggle}
    />
  )
}
