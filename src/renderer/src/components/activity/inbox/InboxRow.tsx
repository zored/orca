import type { Ref } from 'react'
import { Check, Circle, CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { formatRelativeTime } from '../threads/activity-thread-presentation'
import type { InboxCoverage, InboxRow as Row } from './inbox-model'

export function statusLabel(status: Row['status'], t: Translate): string {
  switch (status) {
    case 'working':
      return t('activity.inbox.status.working', 'Working')
    case 'monitoring':
      return t('activity.inbox.status.monitoring', 'In background')
    case 'blocked':
      return t('activity.inbox.status.blocked', 'Blocked')
    case 'waiting':
      return t('activity.inbox.status.waiting', 'Needs your input')
    case 'permission':
      return t('activity.inbox.status.permission', 'Approval needed')
    case 'done':
      return t('activity.inbox.status.done', 'Done')
    case 'failed':
      return t('activity.inbox.status.failed', 'Failed')
    case 'interrupted':
      return t('activity.inbox.status.interrupted', 'Interrupted')
    case 'unconfirmed':
      return t('activity.inbox.status.unconfirmed', 'Unconfirmed')
    case 'unverifiable':
      return t('activity.inbox.status.unverifiable', 'No recent update')
    case 'idle':
      return t('activity.inbox.status.idle', 'Idle')
    case 'open':
      return t('activity.inbox.status.open', 'Open')
    case 'sign-in':
      return t('activity.inbox.status.signIn', 'Sign-in needed')
    case 'item':
      return t('activity.inbox.status.item', 'Needs you item')
  }
}

export function InboxRow({
  row,
  now,
  unread,
  current,
  buttonRef,
  onSelect,
  onOpen,
  onHost,
  onLabel
}: {
  row: Row
  now: number
  unread: boolean | null
  current: boolean
  buttonRef?: Ref<HTMLButtonElement>
  onSelect: () => void
  onOpen: () => void
  onHost: () => void
  onLabel: (label: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const UnreadIcon = unread === null ? CircleHelp : unread ? Circle : Check
  const readLabel =
    unread === null
      ? t('activity.inbox.readUnknown', 'Unread status unknown')
      : unread
        ? t('activity.inbox.unreadState', 'Unread')
        : t('activity.inbox.readState', 'Read')
  return (
    <li
      key={row.key}
      data-current={current}
      className="flex h-8 min-w-0 items-center gap-1.5 border-b border-border px-3 text-xs hover:bg-accent data-[current=true]:bg-accent"
    >
      <span
        title={readLabel}
        aria-label={readLabel}
        className={cn('shrink-0 text-muted-foreground', unread && 'text-foreground')}
      >
        <UnreadIcon className={cn('size-3', unread && 'fill-current')} />
      </span>
      <button
        type="button"
        data-inbox-row=""
        ref={buttonRef}
        tabIndex={current ? 0 : -1}
        aria-current={current}
        onClick={onSelect}
        onDoubleClick={onOpen}
        className="w-1/4 min-w-20 shrink-0 truncate rounded-sm text-left font-medium focus-visible:ring-1 focus-visible:ring-ring"
      >
        {row.title}
      </button>
      <Button variant="ghost-muted" size="xs" className="max-w-32" onClick={onHost}>
        <span className="truncate">{row.place.label}</span>
      </Button>
      {row.labels[0] && (
        <Button
          variant="ghost-muted"
          size="xs"
          className="max-w-32"
          onClick={() => onLabel(row.labels[0])}
        >
          <span className="truncate">{row.labels[0]}</span>
        </Button>
      )}
      <span
        className={cn(
          'shrink-0',
          row.waiting ? 'text-agent-question-text' : 'text-muted-foreground'
        )}
      >
        {statusLabel(row.status, t)}
      </span>
      <span
        className="min-w-0 flex-1 truncate text-muted-foreground"
        title={row.tldr ?? row.preview}
      >
        {row.tldr ?? row.preview}
      </span>
      <span className="shrink-0 text-muted-foreground tabular-nums">
        {row.at ? formatRelativeTime(Math.min(row.at, now), now, locale) : '—'}
      </span>
    </li>
  )
}

export function coverageLabel(status: InboxCoverage, t: Translate): string {
  switch (status) {
    case 'loading':
      return t('activity.inbox.coverage.loading', 'Connecting')
    case 'offline':
      return t('activity.inbox.coverage.offline', 'Offline')
    case 'stale':
      return t('activity.inbox.coverage.stale', 'Offline · cached')
    case 'partial':
      return t('activity.inbox.coverage.partial', 'Partial coverage')
    case 'live':
      return t('activity.inbox.coverage.live', 'Live')
  }
}
