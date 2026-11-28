import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Archive, CornerDownLeft, Moon, RotateCcw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useTranslate } from '@/i18n/use-translate'
import { acknowledgeInboxRow, canSleepInboxRow, openInboxRow, sleepInboxRow } from './inbox-actions'
import { inboxKeyCommand } from './inbox-keyboard'
import { useInboxMarks } from './inbox-local-state'
import type { InboxCoverage, InboxPlace, InboxRow } from './inbox-model'

import { coverageLabel, InboxRow as InboxRowView, statusLabel } from './InboxRow'

const ALL_HOSTS = 'all'

function searchRank(row: InboxRow, query: string): number {
  if (!query || row.title.toLocaleLowerCase().includes(query)) {
    return 0
  }
  if (row.labels.some((label) => label.toLocaleLowerCase().includes(query))) {
    return 1
  }
  return (row.tldr ?? row.preview).toLocaleLowerCase().includes(query) ? 2 : 3
}

export function InboxPanel({
  rows,
  coverage,
  now,
  onRetry,
  onOpen = openInboxRow
}: {
  rows: readonly InboxRow[]
  coverage: ReadonlyMap<string, { place: InboxPlace; status: InboxCoverage }>
  now: number
  onRetry: () => void
  onOpen?: (row: InboxRow) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const marks = useInboxMarks()
  const [needsMe, setNeedsMe] = useState(false)
  const [archive, setArchive] = useState(false)
  const [host, setHost] = useState(ALL_HOSTS)
  const [label, setLabel] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [showChildren, setShowChildren] = useState(false)
  const [sleeping, setSleeping] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const focusRow = useRef(false)
  const selected = useRef<HTMLButtonElement>(null)
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const effectiveHost = coverage.has(host) ? host : ALL_HOSTS
  const visible = useMemo(
    () =>
      rows
        .flatMap((row) => {
          const rank = searchRank(row, normalizedQuery)
          return rank < 3 &&
            marks.archived(row) === archive &&
            (!needsMe || row.waiting) &&
            (effectiveHost === ALL_HOSTS || row.place.key === effectiveHost) &&
            (!label || row.labels.includes(label))
            ? [{ row, rank }]
            : []
        })
        .toSorted((a, b) => {
          return (
            Number(b.row.waiting) - Number(a.row.waiting) ||
            a.rank - b.rank ||
            (a.row.waiting
              ? (a.row.at || Number.MAX_SAFE_INTEGER) - (b.row.at || Number.MAX_SAFE_INTEGER)
              : b.row.at - a.row.at) ||
            a.row.key.localeCompare(b.row.key)
          )
        })
        .map(({ row }) => row),
    [rows, marks, archive, needsMe, effectiveHost, label, normalizedQuery]
  )
  const focused = visible.find((row) => row.key === selectedKey) ?? visible[0]
  const ready = !archive
    ? visible.filter(
        (row) =>
          row.completed &&
          !row.waiting &&
          row.children.length === 0 &&
          coverage.get(row.place.key)?.status === 'live'
      )
    : []

  useLayoutEffect(() => {
    list.current?.focus({ preventScroll: true })
  }, [])
  useLayoutEffect(() => {
    if (selectedKey === null && focused) {
      setSelectedKey(focused.key)
    }
  }, [selectedKey, focused])
  useLayoutEffect(() => {
    if (focusRow.current) {
      focusRow.current = false
      selected.current?.focus({ preventScroll: true })
      selected.current?.scrollIntoView({ block: 'nearest' })
    }
  })

  const open = (row: InboxRow): void => {
    void onOpen(row)
      .then((opened) => {
        if (!opened && row.destination.kind !== 'chat') {
          toast.error(t('activity.inbox.openFailed', 'This surface could not be opened'))
        }
      })
      .catch(() => toast.error(t('activity.inbox.openFailed', 'This surface could not be opened')))
  }
  const markRead = (row: InboxRow): void => {
    const value = marks.unread(row) !== false
    if (!row.readPaneKey || row.unread === null) {
      marks.markRead(row, value)
      return
    }
    void acknowledgeInboxRow(row, value)
      .then(() => marks.markRead(row, value))
      .catch(() =>
        toast.error(t('activity.inbox.readFailed', 'Could not update read status on this host'))
      )
  }
  const clearLayer = (): void => {
    if (showChildren) {
      setShowChildren(false)
    } else if (query || document.activeElement === search.current) {
      setQuery('')
      list.current?.focus()
    } else if (label) {
      setLabel(null)
    } else if (effectiveHost !== ALL_HOSTS) {
      setHost(ALL_HOSTS)
    } else if (archive) {
      setArchive(false)
    } else if (needsMe) {
      setNeedsMe(false)
    }
  }
  const handleKey = (event: KeyboardEvent): void => {
    switch (inboxKeyCommand(event, search.current)) {
      case '/':
        search.current?.focus()
        search.current?.select()
        break
      case 'escape':
        clearLayer()
        break
      case 'archive':
        setArchive(!archive)
        break
      case 'u':
        marks.undo()
        break
      case 't':
        setShowChildren(!showChildren)
        break
      case 'x':
        if (focused) {
          list.current?.focus({ preventScroll: true })
          marks.markArchive([focused], !archive)
        }
        break
      case ' ':
        if (focused) {
          markRead(focused)
        }
        break
      case 'w':
      case 'enter':
        if (focused) {
          open(focused)
        }
        break
      case 'arrowup':
      case 'arrowdown': {
        const index = focused ? visible.indexOf(focused) : -1
        const offset = event.key === 'ArrowUp' ? -1 : 1
        const next = visible[Math.max(0, Math.min(index + offset, visible.length - 1))]
        if (next) {
          focusRow.current = true
          setSelectedKey(next.key)
        }
        break
      }
      case null:
      default:
        return
    }
    event.preventDefault()
    event.stopPropagation()
  }
  const issues = [...coverage.values()].filter((entry) => entry.status !== 'live')
  const sleep = (row: InboxRow): void => {
    setSleeping(true)
    void sleepInboxRow(row)
      .then((changed) => {
        if (!changed) {
          toast.info(t('activity.inbox.sleepIneligible', 'This pane is not eligible to sleep yet'))
        }
      })
      .catch(() =>
        toast.error(
          t('activity.inbox.sleepFailed', 'The host did not confirm that this pane slept')
        )
      )
      .finally(() => setSleeping(false))
  }

  return (
    <section
      aria-label={t('activity.inbox.title', 'Inbox')}
      onKeyDown={handleKey}
      className="flex min-h-0 flex-1 flex-col bg-background"
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
        <Button
          size="xs"
          variant={needsMe ? 'ghost' : 'secondary'}
          aria-pressed={!needsMe}
          onClick={() => setNeedsMe(false)}
        >
          {t('activity.inbox.all', 'All')}
        </Button>
        <Button
          size="xs"
          variant={needsMe ? 'secondary' : 'ghost'}
          aria-pressed={needsMe}
          onClick={() => setNeedsMe(true)}
        >
          {t('activity.inbox.needsMe', 'Needs me')}
        </Button>
        <Select value={effectiveHost} onValueChange={setHost}>
          <SelectTrigger size="sm" aria-label={t('activity.inbox.host', 'Host')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_HOSTS}>{t('activity.inbox.allHosts', 'All hosts')}</SelectItem>
            {[...coverage.values()].map(({ place }) => (
              <SelectItem key={place.key} value={place.key}>
                {place.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative min-w-32 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={search}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            density="compact"
            inset="leadingIcon"
            adornment="trailing"
            aria-label={t('activity.inbox.search', 'Search Inbox')}
            placeholder={t('activity.inbox.search', 'Search Inbox')}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
          >
            <ShortcutKeyCombo keys={['/']} size="compact" />
          </span>
        </div>
        {label && (
          <Button size="xs" variant="outline" onClick={() => setLabel(null)}>
            {label} ×
          </Button>
        )}
        <Button
          size="xs"
          variant={archive ? 'secondary' : 'ghost'}
          onClick={() => setArchive(!archive)}
          aria-pressed={archive}
        >
          <Archive />
          {t('activity.inbox.archive', 'Archive')}
        </Button>
        <Button size="xs" variant="ghost" disabled={!marks.canUndo} onClick={marks.undo}>
          <RotateCcw />
          {t('activity.inbox.undo', 'Undo')}
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={ready.length === 0}
          onClick={() => marks.markArchive(ready, true)}
        >
          {t('activity.inbox.clear', 'Clear completed')}
        </Button>
      </div>
      {issues.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-1 text-xs text-muted-foreground"
        >
          {issues.map(({ place, status }) => (
            <span key={place.key}>
              {place.label}: {coverageLabel(status, t)}
            </span>
          ))}
          <Button variant="ghost" size="xs" onClick={onRetry}>
            {t('activity.inbox.retry', 'Retry')}
          </Button>
        </div>
      )}
      {focused && (
        <div className="shrink-0 border-b border-border bg-card px-3 py-2 text-card-foreground">
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{focused.title}</h2>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setShowChildren(!showChildren)}
              aria-expanded={showChildren}
            >
              {t('activity.inbox.children', 'Background')} ({focused.children.length})
            </Button>
            <Button variant="ghost" size="xs" onClick={() => markRead(focused)}>
              {marks.unread(focused) === false
                ? t('activity.inbox.unread', 'Mark unread')
                : t('activity.inbox.read', 'Mark read')}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => marks.markArchive([focused], !archive)}
            >
              {archive
                ? t('activity.inbox.restore', 'Restore')
                : t('activity.inbox.hide', 'Archive row')}
            </Button>
            {coverage.get(focused.place.key)?.status === 'live' && canSleepInboxRow(focused) && (
              <Button variant="ghost" size="xs" disabled={sleeping} onClick={() => sleep(focused)}>
                <Moon />
                {t('activity.inbox.sleep', 'Sleep pane')}
              </Button>
            )}
            <Button variant="secondary" size="xs" onClick={() => open(focused)}>
              <CornerDownLeft />
              {focused.waiting
                ? t('activity.inbox.respond', 'Respond')
                : t('activity.inbox.open', 'Open')}
            </Button>
          </div>
          <p className="mt-1 max-h-16 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground scrollbar-sleek">
            {focused.preview || statusLabel(focused.status, t)}
          </p>
          {showChildren && (
            <ul className="mt-1 max-h-24 overflow-auto text-xs scrollbar-sleek">
              {focused.children.length > 0 ? (
                focused.children.map((child) => (
                  <li key={child.id}>
                    {child.title} · {child.state}
                  </li>
                ))
              ) : (
                <li>{t('activity.inbox.noChildren', 'No reported background work')}</li>
              )}
            </ul>
          )}
        </div>
      )}
      <div
        ref={list}
        tabIndex={0}
        aria-label={t('activity.inbox.rows', 'Inbox rows')}
        className="min-h-0 flex-1 overflow-auto scrollbar-sleek focus:outline-none"
      >
        {visible.length === 0 && (
          <p className="p-3 text-xs text-muted-foreground">
            {t('activity.inbox.empty', 'No matching activity')}
          </p>
        )}
        <ul>
          {visible.map((row) => (
            <InboxRowView
              key={row.key}
              row={row}
              now={now}
              unread={marks.unread(row)}
              current={row.key === focused?.key}
              buttonRef={row.key === focused?.key ? selected : undefined}
              onSelect={() => setSelectedKey(row.key)}
              onOpen={() => open(row)}
              onHost={() => setHost(effectiveHost === row.place.key ? ALL_HOSTS : row.place.key)}
              onLabel={(value) => setLabel(label === value ? null : value)}
            />
          ))}
        </ul>
      </div>
    </section>
  )
}
