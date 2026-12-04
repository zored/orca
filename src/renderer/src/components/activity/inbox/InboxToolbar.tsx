import type { RefObject } from 'react'
import { Network, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useShortcutKeyDetails } from '@/lib/keyboard/useShortcutLabel'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { InboxShortcut } from './InboxRow'
import type { InboxPlace } from './inbox-model'
import { openAgentTree } from '../agent-tree/agent-tree-tab'

export const ALL_HOSTS = 'all'

export function InboxToolbar({
  compact,
  needsMe,
  onNeedsMeChange,
  unreadOnly,
  onUnreadOnlyChange,
  showWorking,
  hiddenWorking,
  onShowWorkingChange,
  host,
  onHostChange,
  hostPickerOpen,
  onHostPickerOpenChange,
  hostsRef,
  places,
  query,
  onQueryChange,
  searchRef,
  archive,
  onArchiveChange,
  canUndo,
  onUndo,
  canClear,
  onClear
}: {
  compact: boolean
  needsMe: boolean
  onNeedsMeChange: (value: boolean) => void
  unreadOnly: boolean
  onUnreadOnlyChange: (value: boolean) => void
  showWorking: boolean
  hiddenWorking: number
  onShowWorkingChange: (value: boolean) => void
  host: string
  onHostChange: (value: string) => void
  hostPickerOpen: boolean
  onHostPickerOpenChange: (value: boolean) => void
  hostsRef: RefObject<HTMLButtonElement | null>
  places: readonly InboxPlace[]
  query: string
  onQueryChange: (value: string) => void
  searchRef: RefObject<HTMLInputElement | null>
  archive: boolean
  onArchiveChange: (value: boolean) => void
  canUndo: boolean
  onUndo: () => void
  canClear: boolean
  onClear: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const treeShortcut = useShortcutKeyDetails('view.agentTree')
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
      <Button size="xs" variant="outline" onClick={openAgentTree}>
        <Network />
        {t('activity.agentTree.title', 'Agent Tree')}
        {!compact && treeShortcut.keys.length > 0 && (
          <ShortcutKeyCombo {...treeShortcut} size="compact" />
        )}
      </Button>
      <Button
        size="xs"
        variant={needsMe ? 'ghost' : 'secondary'}
        aria-pressed={!needsMe}
        onClick={() => onNeedsMeChange(false)}
      >
        <InboxShortcut keyLabel="a" />
        {t('activity.inbox.all', 'All')}
      </Button>
      <Button
        size="xs"
        variant={needsMe ? 'secondary' : 'ghost'}
        aria-pressed={needsMe}
        onClick={() => onNeedsMeChange(true)}
      >
        <InboxShortcut keyLabel="n" />
        {t('activity.inbox.needsMe', 'Needs me')}
      </Button>
      <Button
        size="xs"
        variant={unreadOnly ? 'secondary' : 'ghost'}
        aria-pressed={unreadOnly}
        onClick={() => onUnreadOnlyChange(!unreadOnly)}
      >
        <InboxShortcut keyLabel="u" />
        {t('activity.inbox.unreadOnly', 'Unread only')}
      </Button>
      <Button
        size="xs"
        variant={showWorking ? 'secondary' : 'ghost'}
        aria-pressed={showWorking}
        onClick={() => onShowWorkingChange(!showWorking)}
      >
        <InboxShortcut keyLabel="v" />
        {showWorking
          ? t('activity.inbox.showWorking', 'Show working')
          : t('activity.inbox.showWorkingCount', 'Show working ({{value0}})', {
              value0: hiddenWorking
            })}
      </Button>
      <Select
        value={host}
        onValueChange={onHostChange}
        open={hostPickerOpen}
        onOpenChange={onHostPickerOpenChange}
      >
        <SelectTrigger
          ref={hostsRef}
          size="xs"
          className="max-w-full"
          aria-label={t('activity.inbox.host', 'Host')}
        >
          <InboxShortcut keyLabel="h" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_HOSTS}>{t('activity.inbox.allHosts', 'All hosts')}</SelectItem>
          {places.map((place) => (
            <SelectItem key={place.key} value={place.key}>
              {place.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className={cn('relative min-w-32 flex-1', compact && 'basis-full')}>
        <Search className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={searchRef}
          value={query}
          onChange={(event) => onQueryChange(event.currentTarget.value)}
          density="compact"
          inset="leadingIcon"
          adornment="trailing"
          aria-label={t('activity.inbox.search', 'Search Inbox')}
          placeholder={t('activity.inbox.search', 'Search Inbox')}
        />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">
          <InboxShortcut keyLabel="/" />
        </span>
      </div>
      <Button
        size="xs"
        variant={archive ? 'secondary' : 'ghost'}
        onClick={() => onArchiveChange(!archive)}
        aria-pressed={archive}
      >
        <InboxShortcut keyLabel="⇧A" />
        {t('activity.inbox.archive', 'Archive')}
      </Button>
      <Button size="xs" variant="ghost" disabled={!canUndo} onClick={onUndo}>
        <InboxShortcut keyLabel="z" />
        {t('activity.inbox.undo', 'Undo')}
      </Button>
      <Button size="xs" variant="outline" disabled={!canClear} onClick={onClear}>
        <InboxShortcut keyLabel="c" />
        {t('activity.inbox.clear', 'Clear completed')}
      </Button>
    </div>
  )
}
