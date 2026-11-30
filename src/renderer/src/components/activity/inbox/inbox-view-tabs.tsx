import { useRef, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { inboxKeyCommand } from './inbox-keyboard'
import { InboxShortcut } from './InboxRow'

export function InboxViewTabs({
  inbox,
  onChange,
  activityLabel,
  activityRef
}: {
  inbox: boolean
  onChange: (inbox: boolean) => void
  activityLabel: string
  activityRef: React.RefObject<HTMLButtonElement | null>
}): React.JSX.Element {
  const t = useTranslate()
  const inboxRef = useRef<HTMLButtonElement>(null)
  const handleKey = (event: KeyboardEvent): void => {
    const command = inboxKeyCommand(event.nativeEvent, event.currentTarget)
    if (command !== 'activity' && command !== 'inbox') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    onChange(command === 'inbox')
    const tab = command === 'inbox' ? inboxRef : activityRef
    tab.current?.focus()
  }
  return (
    <div
      onKeyDown={handleKey}
      className="flex shrink-0 items-center gap-1 border-b border-border px-3 py-1"
    >
      <Button
        ref={inboxRef}
        variant={inbox ? 'secondary' : 'ghost'}
        size="xs"
        aria-pressed={inbox}
        onClick={() => onChange(true)}
      >
        <InboxShortcut keyLabel="i" />
        {t('activity.inbox.title', 'Inbox')}
      </Button>
      <Button
        ref={activityRef}
        variant={inbox ? 'ghost' : 'secondary'}
        size="xs"
        aria-pressed={!inbox}
        onClick={() => onChange(false)}
      >
        <InboxShortcut keyLabel="g" />
        {activityLabel}
      </Button>
    </div>
  )
}
