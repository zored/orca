import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { acknowledgeInboxRow, canSleepInboxRow, openInboxRow, sleepInboxRow } from './inbox-actions'
import { inboxKeyCommand } from './inbox-keyboard'
import { restoreInboxSidebarFocus } from './inbox-sidebar-focus'
import { ALL_HOSTS, InboxToolbar } from './InboxToolbar'
import { useInboxMarks } from './inbox-local-state'
import { visibleInboxRows, type InboxCoverage, type InboxPlace, type InboxRow } from './inbox-model'

import { coverageLabel, InboxRow as InboxRowView, InboxShortcut, statusLabel } from './InboxRow'

export function InboxPanel({
  rows,
  coverage,
  now,
  onRetry,
  sidebar = false,
  onBack,
  onOpen = openInboxRow
}: {
  rows: readonly InboxRow[]
  coverage: ReadonlyMap<string, { place: InboxPlace; status: InboxCoverage }>
  now: number
  onRetry: () => void
  sidebar?: boolean
  onBack?: () => void
  onOpen?: (row: InboxRow) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const marks = useInboxMarks()
  const [needsMe, setNeedsMe] = useState(false)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [hostPickerOpen, setHostPickerOpen] = useState(false)
  const [archive, setArchive] = useState(false)
  const [host, setHost] = useState(ALL_HOSTS)
  const [label, setLabel] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [showChildren, setShowChildren] = useState(false)
  const [sleeping, setSleeping] = useState(false)
  const hosts = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const focusRow = useRef(false)
  const selected = useRef<HTMLButtonElement>(null)
  const effectiveHost = coverage.has(host) ? host : ALL_HOSTS
  const visible = visibleInboxRows(
    rows,
    {
      archive,
      needsMe,
      unreadOnly,
      host: effectiveHost === ALL_HOSTS ? null : effectiveHost,
      label,
      query
    },
    marks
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
  const toggleHost = (key: string): void => {
    setHost(effectiveHost === key ? ALL_HOSTS : key)
  }
  const toggleLabel = (value: string): void => {
    setLabel(label === value ? null : value)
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
    } else if (unreadOnly) {
      setUnreadOnly(false)
    } else if (needsMe) {
      setNeedsMe(false)
    } else {
      onBack?.()
    }
  }
  const handleKey = (event: KeyboardEvent): void => {
    const command = inboxKeyCommand(event.nativeEvent, event.currentTarget, search.current)
    switch (command) {
      case 'all':
        setNeedsMe(false)
        break
      case 'needs-me':
        setNeedsMe(true)
        break
      case 'unread':
        setUnreadOnly(!unreadOnly)
        break
      case 'hosts':
        hosts.current?.focus()
        setHostPickerOpen(true)
        break
      case 'row-host':
        if (focused) {
          toggleHost(focused.place.key)
        }
        break
      case 'label':
        setLabel(label ? null : (focused?.labels[0] ?? null))
        break
      case 'search':
        search.current?.focus()
        search.current?.select()
        break
      case 'back':
        if (event.target === search.current || !sidebar || !restoreInboxSidebarFocus()) {
          clearLayer()
        }
        break
      case 'archive':
        setArchive(!archive)
        break
      case 'undo':
        marks.undo()
        break
      case 'clear':
        if (ready.length > 0) {
          list.current?.focus({ preventScroll: true })
          marks.markArchive(ready, true)
        }
        break
      case 'retry':
        if (issues.length > 0) {
          onRetry()
        }
        break
      case 'activity':
        onBack?.()
        break
      case 'background':
        setShowChildren(!showChildren)
        break
      case 'archive-row':
        if (focused) {
          list.current?.focus({ preventScroll: true })
          marks.markArchive([focused], !archive)
        }
        break
      case 'mark-read':
        if (focused) {
          list.current?.focus({ preventScroll: true })
          markRead(focused)
        }
        break
      case 'sleep':
        if (canSleep && !sleeping && focused) {
          sleep(focused)
        }
        break
      case 'open':
        if (focused) {
          open(focused)
        }
        break
      case 'previous':
      case 'next': {
        const index = focused ? visible.indexOf(focused) : -1
        const offset = command === 'previous' ? -1 : 1
        const next = visible[Math.max(0, Math.min(index + offset, visible.length - 1))]
        if (next && next.key !== selectedKey) {
          focusRow.current = true
          setSelectedKey(next.key)
        }
        break
      }
      case 'inbox':
      case null:
        return
    }
    event.preventDefault()
    event.stopPropagation()
  }
  const issues = [...coverage.values()].filter((entry) => entry.status !== 'live')
  const canSleep =
    focused && coverage.get(focused.place.key)?.status === 'live' && canSleepInboxRow(focused)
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
      data-sidebar-inbox={sidebar ? '' : undefined}
      className={cn('flex min-h-0 flex-1 flex-col', !sidebar && 'bg-background')}
    >
      <InboxToolbar
        compact={sidebar}
        needsMe={needsMe}
        onNeedsMeChange={setNeedsMe}
        unreadOnly={unreadOnly}
        onUnreadOnlyChange={setUnreadOnly}
        host={effectiveHost}
        onHostChange={setHost}
        hostPickerOpen={hostPickerOpen}
        onHostPickerOpenChange={setHostPickerOpen}
        hostsRef={hosts}
        places={[...coverage.values()].map(({ place }) => place)}
        query={query}
        onQueryChange={setQuery}
        searchRef={search}
        label={label}
        onClearLabel={() => setLabel(null)}
        archive={archive}
        onArchiveChange={setArchive}
        canUndo={marks.canUndo}
        onUndo={marks.undo}
        canClear={ready.length > 0}
        onClear={() => marks.markArchive(ready, true)}
      />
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
            <InboxShortcut keyLabel="r" />
            {t('activity.inbox.retry', 'Retry')}
          </Button>
        </div>
      )}
      {focused && (
        <div className="shrink-0 border-b border-border bg-card px-3 py-2 text-card-foreground">
          <div className="flex flex-wrap items-center gap-1">
            <h2
              className={cn('min-w-0 flex-1 truncate text-sm font-medium', sidebar && 'basis-full')}
            >
              {focused.title}
            </h2>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setShowChildren(!showChildren)}
              aria-expanded={showChildren}
            >
              <InboxShortcut keyLabel="t" />
              {t('activity.inbox.children', 'Background')} ({focused.children.length})
            </Button>
            <Button variant="ghost" size="xs" onClick={() => markRead(focused)}>
              <InboxShortcut keyLabel="Space" />
              {marks.unread(focused) === false
                ? t('activity.inbox.unread', 'Mark unread')
                : t('activity.inbox.read', 'Mark read')}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => marks.markArchive([focused], !archive)}
            >
              <InboxShortcut keyLabel="x" />
              {archive
                ? t('activity.inbox.restore', 'Restore')
                : t('activity.inbox.hide', 'Archive row')}
            </Button>
            {canSleep && (
              <Button variant="ghost" size="xs" disabled={sleeping} onClick={() => sleep(focused)}>
                <InboxShortcut keyLabel="s" />
                {t('activity.inbox.sleep', 'Sleep pane')}
              </Button>
            )}
            <Button variant="secondary" size="xs" onClick={() => open(focused)}>
              <InboxShortcut keyLabel="↵" />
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
        data-sidebar-inbox-list={sidebar ? '' : undefined}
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
              compact={sidebar}
              buttonRef={row.key === focused?.key ? selected : undefined}
              onSelect={() => setSelectedKey(row.key)}
              onOpen={() => open(row)}
              onHost={() => toggleHost(row.place.key)}
              onLabel={toggleLabel}
            />
          ))}
        </ul>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 border-t border-border px-3 py-1 text-2xs text-muted-foreground">
        <InboxShortcut keyLabel="j / k" />
        <InboxShortcut keyLabel="↓ / ↑" />
        {t('activity.inbox.move', 'Move')}
        <InboxShortcut keyLabel="Esc" />
        {t('activity.inbox.back', 'Back')}
      </div>
    </section>
  )
}
