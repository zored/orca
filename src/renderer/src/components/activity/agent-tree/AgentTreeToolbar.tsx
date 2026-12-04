import { ChevronsDown, ChevronsUp, Network, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { InboxPlace } from '../inbox/inbox-model'
import { treeStatusLabel, type TreeStatus } from './agent-tree-presentation'

const STATUSES: readonly TreeStatus[] = ['working', 'waiting', 'failed', 'idle', 'sleeping', 'done']

export type AgentTreeFilters = {
  query: string
  status: TreeStatus | 'all'
  host: string
  agent: string
  recent: boolean
  coordinators: boolean
  unread: boolean
  nonempty: boolean
  closedItems: boolean
}

export function AgentTreeToolbar({
  filters,
  onChange,
  collapseAll,
  onClose,
  places,
  inventory,
  visibleSessions
}: {
  filters: AgentTreeFilters
  onChange: (changes: Partial<AgentTreeFilters>) => void
  collapseAll: (value: boolean) => void
  onClose: () => void
  places: readonly InboxPlace[]
  inventory: {
    sessions: number
    agents: readonly string[]
    counts: ReadonlyMap<TreeStatus, number>
  }
  visibleSessions: number
}): React.JSX.Element {
  const t = useTranslate()
  const { query, status, host, agent, recent, coordinators, unread, nonempty, closedItems } =
    filters
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted px-3">
        <div className="flex h-8 items-center gap-1.5 border-b-2 border-ring bg-background px-2 text-xs font-semibold">
          <Network className="size-3.5 text-muted-foreground" />
          {t('activity.agentTree.title', 'Agent Tree')}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t('activity.agentTree.closeTab', 'Close Agent Tree tab')}
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button size="xs" variant="ghost" onClick={() => collapseAll(true)}>
            <ChevronsUp />
            {t('activity.agentTree.collapseAll', 'Collapse all')}
          </Button>
          <Button size="xs" variant="ghost" onClick={() => collapseAll(false)}>
            <ChevronsDown />
            {t('activity.agentTree.expandAll', 'Expand all')}
          </Button>
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            density="compact"
            className="w-64"
            type="search"
            aria-label={t('activity.agentTree.search', 'Search name, TLDR, host, agent')}
            placeholder={t('activity.agentTree.search', 'Search name, TLDR, host, agent')}
            value={query}
            onChange={(event) => onChange({ query: event.currentTarget.value })}
          />
          <div className="flex flex-wrap gap-0.5 rounded-md bg-muted p-0.5">
            <Button
              size="xs"
              variant={status === 'all' ? 'secondary' : 'ghost'}
              aria-pressed={status === 'all'}
              onClick={() => onChange({ status: 'all' })}
            >
              {t('activity.inbox.all', 'All')} {inventory.sessions}
            </Button>
            {STATUSES.map((value) => (
              <Button
                key={value}
                size="xs"
                variant={status === value ? 'secondary' : 'ghost'}
                aria-pressed={status === value}
                onClick={() => onChange({ status: value })}
              >
                {treeStatusLabel(value, t)} {inventory.counts.get(value) ?? 0}
              </Button>
            ))}
          </div>
          <span className="ml-auto text-2xs tabular-nums text-muted-foreground">
            {t('activity.agentTree.sessionCount', '{{shown}} / {{total}} sessions', {
              shown: visibleSessions,
              total: inventory.sessions
            })}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="xs"
            variant={recent ? 'secondary' : 'outline'}
            aria-pressed={recent}
            onClick={() => onChange({ recent: !recent })}
          >
            {t('activity.agentTree.recent', 'Last hour')}
          </Button>
          <Button
            size="xs"
            variant={coordinators ? 'secondary' : 'outline'}
            aria-pressed={coordinators}
            onClick={() => onChange({ coordinators: !coordinators })}
          >
            {t('activity.agentTree.coordinators', 'Coordinators')}
          </Button>
          <Button
            size="xs"
            variant={unread ? 'secondary' : 'outline'}
            aria-pressed={unread}
            onClick={() => onChange({ unread: !unread })}
          >
            {t('activity.inbox.unreadOnly', 'Unread only')}
          </Button>
          <Button
            size="xs"
            variant={nonempty ? 'secondary' : 'outline'}
            aria-pressed={nonempty}
            onClick={() => onChange({ nonempty: !nonempty })}
          >
            {t('activity.agentTree.nonempty', 'Hide empty groups')}
          </Button>
          <Select value={host} onValueChange={(value) => onChange({ host: value })}>
            <SelectTrigger size="xs" aria-label={t('activity.inbox.host', 'Host')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('activity.inbox.allHosts', 'All hosts')}</SelectItem>
              {places.map((place) => (
                <SelectItem key={place.key} value={place.key}>
                  {place.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={agent} onValueChange={(value) => onChange({ agent: value })}>
            <SelectTrigger size="xs" aria-label={t('activity.agentTree.agent', 'Agent')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('activity.agentTree.allAgents', 'All agents')}</SelectItem>
              {inventory.agents.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="xs"
            variant={closedItems ? 'secondary' : 'outline'}
            aria-pressed={closedItems}
            onClick={() => onChange({ closedItems: !closedItems })}
          >
            {t('activity.agentTree.closedItems', 'Closed items')}
          </Button>
        </div>
      </div>
    </>
  )
}
