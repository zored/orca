import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { useTranslate } from '@/i18n/use-translate'
import { botHomeIdleMinutes } from '../../../../../shared/bots-global-settings'
import { NumberField, SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { useServerBotsEnabled } from './use-server-bots-enabled'

export function BotHomeRotationSettings({
  minutes,
  onChange
}: {
  minutes?: number
  onChange: (minutes: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <NumberField
      label={t('settings.bots.homeRotationIdle', 'Home Chat rotation delay')}
      description={t(
        'settings.bots.homeRotationIdleDescription',
        'Start a fresh Home after this much idle time once the chat reaches 200,000 context tokens.'
      )}
      suffix={t('settings.bots.homeRotationMinutes', 'min')}
      value={botHomeIdleMinutes(minutes)}
      min={1}
      integer
      onChange={onChange}
    />
  )
}

export function ServerBotOptions({
  hostId,
  host
}: {
  hostId: ExecutionHostId
  host: string
}): React.JSX.Element {
  const t = useTranslate()
  const { enabled, blocked, set, idleMinutes, setIdleMinutes } = useServerBotsEnabled(hostId, host)
  return (
    <>
      <SettingsSwitchRow
        label={t('settings.bots.enableOnHost', 'Enable bots on {{host}}', { host })}
        description={
          blocked
            ? t('settings.bots.teamDisabled', 'Bots are turned off by your team.')
            : t(
                'settings.bots.enableOnHostDescription',
                'Lets {{host}}’s bots take messages and run automations, for every device paired to it. Turning this off hides them everywhere; their folders, memory and chats stay on {{host}}.',
                { host }
              )
        }
        checked={enabled ?? false}
        disabled={enabled === null || blocked}
        onChange={() => void set(!enabled)}
      />
      {enabled && idleMinutes !== undefined ? (
        <BotHomeRotationSettings
          minutes={idleMinutes}
          onChange={(minutes) => void setIdleMinutes(minutes)}
        />
      ) : null}
    </>
  )
}
