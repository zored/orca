import { memo, type Ref } from 'react'
import { Check, Circle, CircleHelp, FolderGit2 } from 'lucide-react'
import Markdown, { type Components } from 'react-markdown'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { RepoMark } from '@/components/repo/RepoMark'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { formatRelativeTime } from '../threads/activity-thread-presentation'
import { inboxMessage, type InboxCoverage, type InboxRow as Row } from './inbox-model'

function statusLabel(status: Row['status'], t: Translate): string {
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

export function InboxShortcut({ keyLabel }: { keyLabel: string }): React.JSX.Element {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0">
      <ShortcutKeyCombo keys={[keyLabel]} size="compact" />
    </span>
  )
}

const previewComponents: Components = {
  a: ({ children }) => <span className="underline">{children}</span>,
  code: ({ children }) => <code className="rounded bg-muted font-mono">{children}</code>
}

const InboxMessage = memo(function InboxMessage({ text }: { text: string }): React.JSX.Element {
  return (
    <span className="line-clamp-2 min-w-0 break-words text-muted-foreground">
      <Markdown
        skipHtml
        unwrapDisallowed
        allowedElements={['a', 'br', 'strong', 'em', 'code', 'del']}
        components={previewComponents}
      >
        {text}
      </Markdown>
    </span>
  )
})

function InboxProject({
  project,
  hostId
}: {
  project: NonNullable<Row['project']>
  hostId: Row['place']['hostId']
}): React.JSX.Element {
  const repo = useAppStoreKey('repos', (repos) =>
    repos.find(
      (candidate) => candidate.id === project.id && getRepoExecutionHostId(candidate) === hostId
    )
  )
  return (
    <span className="flex min-w-0 items-center gap-1" title={project.name}>
      {repo ? <RepoMark repo={repo} size="sm" /> : <FolderGit2 className="size-3 shrink-0" />}
      <span className="truncate">{project.name}</span>
    </span>
  )
}

export function InboxRow({
  row,
  now,
  unread,
  current,
  compact = false,
  buttonRef,
  onSelect,
  onOpen
}: {
  row: Row
  now: number
  unread: boolean | null
  current: boolean
  compact?: boolean
  buttonRef?: Ref<HTMLButtonElement>
  onSelect: () => void
  onOpen: () => void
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
  const status = statusLabel(row.status, t)
  const branch = row.branch?.replace(/^refs\/heads\//, '')
  const message = inboxMessage(row)
  return (
    <li data-current={current} className="min-w-0 border-b border-border">
      <button
        type="button"
        data-inbox-row=""
        ref={buttonRef}
        tabIndex={current ? 0 : -1}
        aria-current={current}
        onFocus={onSelect}
        onClick={onOpen}
        className={cn(
          'grid w-full min-w-0 cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1.5 gap-y-0.5 px-3 py-1.5 text-left text-xs focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring',
          compact
            ? 'hover:bg-sidebar-accent aria-[current=true]:bg-sidebar-accent'
            : 'hover:bg-accent aria-[current=true]:bg-accent'
        )}
      >
        <span
          title={readLabel}
          aria-label={readLabel}
          className={cn('text-muted-foreground', unread && 'text-foreground')}
        >
          <UnreadIcon className={cn('size-3', unread && 'fill-current')} />
        </span>
        <span className="truncate font-medium">{row.title}</span>
        <span className="text-right text-muted-foreground tabular-nums">
          {row.at ? formatRelativeTime(Math.min(row.at, now), now, locale) : '—'}
        </span>
        <span className="col-span-2 col-start-2 flex min-w-0 items-center gap-1.5 text-muted-foreground opacity-80">
          {row.project && <InboxProject project={row.project} hostId={row.place.hostId} />}
          <span className="truncate" title={row.place.label}>
            {row.place.label}
          </span>
          {branch && (
            <span className="truncate" title={branch}>
              {branch}
            </span>
          )}
          <span
            className={cn(
              'shrink-0',
              row.status === 'done' && 'text-status-success',
              row.waiting && 'text-agent-question-text'
            )}
            title={status}
          >
            {status}
          </span>
        </span>
        {message && (
          <span className="col-span-2 col-start-2 min-w-0">
            <InboxMessage text={message} />
          </span>
        )}
      </button>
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
