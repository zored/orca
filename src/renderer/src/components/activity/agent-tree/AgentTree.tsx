import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { refreshBots, useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useBotItems } from '@/components/bots/items/use-bot-items'
import { useNow } from '@/lib/window-activity/use-now'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { closeStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-close'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/bot-items'
import {
  InboxHostReader,
  readCachedInboxHost,
  useInboxSources,
  type InboxHostRead
} from '../inbox/inbox-hosts'
import { inboxKey } from '../inbox/inbox-model'
import {
  agentTreeCanDismiss,
  buildAgentTree,
  pruneAgentTree,
  type AgentTreeNode
} from './agent-tree-model'
import { AgentTreeBranch, type AgentTreeBranchActions } from './AgentTreeBranch'
import { filterAgentTree, treeStatus, type TreeStatus } from './agent-tree-presentation'
import { AgentTreeToolbar, type AgentTreeFilters } from './AgentTreeToolbar'
import './agent-tree.css'

const EMPTY_ITEMS: readonly BotItem[] = []

function visitTree(nodes: readonly AgentTreeNode[], visit: (node: AgentTreeNode) => void): void {
  for (const node of nodes) {
    visit(node)
    visitTree(node.children, visit)
  }
}

const TreeItemsReader = memo(function TreeItemsReader({
  bot,
  id,
  report
}: {
  bot: Bot
  id: string
  report: (id: string, items: readonly BotItem[] | undefined) => void
}): null {
  const { read } = useBotItems(bot)
  useEffect(() => report(id, read?.items ?? EMPTY_ITEMS), [id, read?.items, report])
  useEffect(() => () => report(id, undefined), [id, report])
  return null
})

export default function AgentTree({ onClose }: { onClose: () => void }): React.JSX.Element {
  const t = useTranslate()
  const sources = useInboxSources()
  const botsEnabled = useBotsEnabled()
  const bots = useBots(botsEnabled)
  const [hosts, setHosts] = useState<ReadonlyMap<string, InboxHostRead>>(() => new Map())
  const [items, setItems] = useState<ReadonlyMap<string, readonly BotItem[]>>(() => new Map())
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState<AgentTreeFilters>({
    query: '',
    status: 'all',
    host: 'all',
    agent: 'all',
    coordinators: false,
    unread: false,
    nonempty: false,
    closedItems: false,
    recent: false
  })
  const { query, status, host, agent, recent, coordinators, unread, nonempty, closedItems } =
    filters
  const changeFilters = (changes: Partial<typeof filters>): void =>
    setFilters((previous) => ({ ...previous, ...changes }))
  const now = useNow(60_000, recent)
  const [collapsed, setCollapsed] = useState<ReadonlyMap<string, boolean>>(() => new Map())
  const [allCollapsed, setAllCollapsed] = useState<boolean | null>(null)
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set())
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set())
  const reportHost = useCallback((key: string, read: InboxHostRead) => {
    setHosts((previous) => new Map(previous).set(key, read))
  }, [])
  const reportItems = useCallback((key: string, value: readonly BotItem[] | undefined) => {
    setItems((previous) => {
      if (previous.get(key) === value) {
        return previous
      }
      const next = new Map(previous)
      if (value) {
        next.set(key, value)
      } else {
        next.delete(key)
      }
      return next
    })
  }, [])
  const reads = useMemo(
    () =>
      sources.map(
        (source) =>
          hosts.get(JSON.stringify([source.key, source.revision])) ?? readCachedInboxHost(source)
      ),
    [sources, hosts]
  )
  const places = useMemo(
    () => [
      ...new Map(
        reads.flatMap((read) => read.places.map((place) => [place.key, place] as const))
      ).values()
    ],
    [reads]
  )
  const botSources = useMemo(() => {
    const byHost = new Map(sources.map((source) => [source.hostId, source]))
    return bots.flatMap((bot) => {
      const source = byHost.get(bot.hostId)
      return source ? [{ bot, id: inboxKey(source, 'bot', bot.id) }] : []
    })
  }, [bots, sources])
  const roots = useMemo(
    () =>
      buildAgentTree({
        places,
        bots,
        items,
        workspaces: reads.flatMap((read) => read.workspaces),
        rows: reads.flatMap((read) =>
          read.coverage === 'stale' || read.coverage === 'offline' || read.coverage === 'loading'
            ? read.rows.map((row) => (row.live ? { ...row, live: false } : row))
            : read.rows
        )
      }),
    [bots, items, places, reads]
  )
  const available = useMemo(
    () => pruneAgentTree(roots, closed, dismissed),
    [roots, closed, dismissed]
  )
  const inventory = useMemo(() => {
    const closeable = new Set<string>()
    const agents = new Set<string>()
    const counts = new Map<TreeStatus, number>()
    let sessions = 0
    visitTree(available, (node) => {
      if (agentTreeCanDismiss(node)) {
        closeable.add(node.id)
      }
      if ('row' in node) {
        sessions += 1
        if (node.row.agent) {
          agents.add(node.row.agent)
        }
        const state = treeStatus(node.row)
        counts.set(state, (counts.get(state) ?? 0) + 1)
      }
    })
    return { closeable, agents: [...agents].sort(), counts, sessions }
  }, [available])
  const selectedHost = places.some((place) => place.key === host) ? host : 'all'
  const selectedAgent = inventory.agents.includes(agent) ? agent : 'all'
  const since = recent ? now - 3_600_000 : null
  const filtering =
    Boolean(query.trim()) ||
    status !== 'all' ||
    selectedAgent !== 'all' ||
    coordinators ||
    unread ||
    recent
  const visible = useMemo(
    () =>
      filterAgentTree(
        available,
        {
          query,
          status,
          host: selectedHost,
          agent: selectedAgent,
          coordinators,
          unread,
          nonempty,
          closedItems,
          since
        },
        t
      ),
    [
      available,
      query,
      status,
      selectedHost,
      selectedAgent,
      coordinators,
      unread,
      nonempty,
      closedItems,
      since,
      t
    ]
  )
  const actions: AgentTreeBranchActions = {
    collapsed: (node) =>
      collapsed.get(node.id) ??
      allCollapsed ??
      (!filtering &&
        (node.kind === 'items' ||
          (node.kind === 'bot' && !node.root && node.bot.name.toLowerCase() !== 'orca'))),
    canDismiss: (node) => inventory.closeable.has(node.id),
    toggle: (node, recursive) => {
      const next = !actions.collapsed(node)
      setCollapsed((previous) => {
        const values = new Map(previous).set(node.id, next)
        if (recursive) {
          visitTree(node.children, (child) => values.set(child.id, next))
        }
        return values
      })
    },
    close: async (node) => {
      if (!('row' in node)) {
        setDismissed((previous) => new Set(previous).add(node.id))
        return
      }
      const { destination, place } = node.row
      if (destination.kind === 'chat') {
        if ((await closeStructuredAgentSession(place.target, destination.sessionId)) !== 'closed') {
          throw new Error('The host does not support closing native chats')
        }
      } else if (destination.kind === 'terminal' && destination.handle) {
        await callRuntimeRpc(place.target, 'terminal.close', { terminal: destination.handle })
      } else {
        throw new Error('The session has no close address')
      }
      setClosed((previous) => new Set(previous).add(node.id))
    }
  }
  const collapseAll = (value: boolean): void => {
    setAllCollapsed(value)
    setCollapsed(new Map())
  }
  const offline = reads.flatMap((read) =>
    ['offline', 'stale', 'partial'].includes(read.coverage)
      ? read.places.map((place) => place.label)
      : []
  )
  let visibleSessions = 0
  visitTree(visible, (node) => {
    if ('row' in node) {
      visibleSessions += 1
    }
  })
  return (
    <section
      className="flex min-h-0 flex-1 flex-col"
      aria-label={t('activity.agentTree.title', 'Agent Tree')}
    >
      {sources.map((source) => (
        <InboxHostReader
          key={JSON.stringify([source.key, source.revision])}
          source={source}
          report={reportHost}
          attempt={attempt}
        />
      ))}
      {botSources.map(({ bot, id }) => (
        <TreeItemsReader key={id} bot={bot} id={id} report={reportItems} />
      ))}
      <AgentTreeToolbar
        filters={{ ...filters, host: selectedHost, agent: selectedAgent }}
        onChange={changeFilters}
        collapseAll={collapseAll}
        onClose={onClose}
        places={places}
        inventory={inventory}
        visibleSessions={visibleSessions}
      />
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-auto px-4 py-3">
        {visible.length > 0 ? (
          <ul data-agent-tree-roots="">
            {visible.map((node) => (
              <AgentTreeBranch key={node.id} node={node} depth={0} actions={actions} />
            ))}
          </ul>
        ) : (
          <p className="py-2 text-sm text-muted-foreground">
            {t('activity.agentTree.empty', 'No matching agents or groups.')}
          </p>
        )}
      </div>
      {offline.length > 0 && (
        <div className="flex shrink-0 items-center gap-2 border-t border-border px-4 py-1 text-2xs text-muted-foreground">
          {t('activity.agentTree.partial', 'Incomplete data: {{hosts}}', {
            hosts: [...new Set(offline)].join(', ')
          })}
          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              setAttempt((value) => value + 1)
              if (botsEnabled) {
                void refreshBots()
              }
            }}
          >
            {t('activity.inbox.retry', 'Retry')}
          </Button>
        </div>
      )}
    </section>
  )
}
