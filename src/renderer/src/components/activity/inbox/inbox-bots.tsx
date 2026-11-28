import { memo, useEffect, useMemo } from 'react'
import { openBotHomeTab } from '@/lib/bot-catalog'
import { botTarget } from '@/lib/bot-hosts'
import { reviewAccessRequest } from '@/lib/bot-access-requests'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { manageConnectors } from '@/components/bots/AddConnectorDialog'
import { openPairedAskChat, pairedAskSenderName } from '@/components/bots/BotPairedAskNeedRow'
import { botActivityRowTitle } from '@/components/bots/bot-activity-row-title'
import { botConnectorTitleText } from '@/components/bots/bot-connector-titles'
import { connectorNeed } from '@/components/bots/bot-connector-need'
import { botWorkerRowOpener } from '@/components/bots/bot-worker-open'
import { openBotAutomation } from '@/components/bots/bot-automation-open'
import { openBotSession } from '@/components/bots/bot-session-open'
import { useBotItems } from '@/components/bots/items/use-bot-items'
import { openBotItem } from '@/components/bots/items/bot-item-open'
import { useBotNow, type BotNeedView } from '@/components/bots/use-bot-now'
import {
  botItemGroupOf,
  botItemStaleDays,
  isBotItemUnseen
} from '../../../../../shared/bots/bot-item-groups'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/bot-items'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { structuredAgentSessionStatusPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-tab'
import { inboxKey, type InboxPlace, type InboxRow } from './inbox-model'

type BotInboxRow = InboxRow & { replaces?: string }
export type InboxBotRead = { rows: BotInboxRow[]; partial: boolean }

function botRow(
  bot: Bot,
  place: InboxPlace,
  id: string,
  title: string,
  at: number,
  open: () => void | Promise<unknown>,
  options: Partial<BotInboxRow> = {}
): BotInboxRow {
  return {
    key: inboxKey(place, 'bot', `${bot.id}:${id}`),
    place,
    title,
    at,
    activityAt: at,
    labels: [bot.name],
    status: 'waiting',
    waiting: true,
    unread: null,
    preview: '',
    completed: false,
    children: [],
    destination: { kind: 'bot', open },
    ...options
  }
}

function linkedChat(
  bot: Bot,
  place: InboxPlace,
  sessionId: string,
  title: string,
  at: number
): BotInboxRow {
  return botRow(bot, place, `chat:${sessionId}`, title, at, () => openBotSession(bot, sessionId), {
    replaces: inboxKey(place, 'chat', sessionId),
    readPaneKey: structuredAgentSessionStatusPaneKey(sessionId),
    destination: { kind: 'chat', workspaceId: folderWorkspaceKey(bot.folderWorkspaceId), sessionId }
  })
}

function needRow(
  bot: Bot,
  place: InboxPlace,
  need: BotNeedView,
  places: ReadonlyMap<string, InboxPlace>,
  t: Translate
): BotInboxRow {
  switch (need.kind) {
    case 'chat': {
      const title = t('bots.needs.chat', 'Your chat with {{name}}', { name: bot.name })
      return bot.chatSessionId
        ? linkedChat(bot, place, bot.chatSessionId, title, 0)
        : botRow(bot, place, need.key, title, 0, () => openBotHomeTab(bot))
    }
    case 'side-chat':
      return linkedChat(
        bot,
        place,
        need.sessionId,
        need.title || t('bots.chats.untitled', 'New chat'),
        0
      )
    case 'session': {
      const row = need.row
      const title = botActivityRowTitle(row)
      if (row.kind === 'thread') {
        return linkedChat(bot, place, row.sessionId, title, row.at)
      }
      if (row.kind === 'run') {
        if (row.sessionId) {
          return linkedChat(bot, place, row.sessionId, title, row.at)
        }
        return botRow(bot, place, need.key, title, row.at, () =>
          openBotAutomation(bot.hostId, row.automationId, row.runId)
        )
      }
      const workerPlace = (row.hostId && places.get(row.hostId)) || place
      const chatSessionId = row.worker?.chatSessionId
      const replaces = chatSessionId
        ? inboxKey(workerPlace, 'chat', chatSessionId)
        : row.paneKey
          ? inboxKey(workerPlace, 'terminal', row.paneKey)
          : undefined
      const open = botWorkerRowOpener(row, botTarget(bot)) ?? (() => openBotHomeTab(bot))
      return botRow(bot, workerPlace, need.key, title, row.at, open, {
        replaces,
        status: row.dot === 'permission' ? 'permission' : 'blocked',
        waiting: row.dot === 'permission' || row.dot === 'waiting',
        preview: row.tool?.input ?? ''
      })
    }
    case 'connector': {
      const name = botConnectorTitleText(need.connector.title)
      return botRow(
        bot,
        place,
        need.key,
        name,
        0,
        () => manageConnectors(bot, need.connector.key),
        {
          status: 'sign-in',
          preview: connectorNeed(need.connector, name, t)
        }
      )
    }
    case 'access':
      return botRow(
        bot,
        place,
        need.key,
        t('bots.needs.access', '{{person}} asked for access', {
          person: need.request.requester.name || need.request.requester.handle
        }),
        need.request.createdAt,
        () => reviewAccessRequest(need.request),
        { status: 'permission' }
      )
    case 'paired-ask':
      return botRow(
        bot,
        place,
        need.key,
        t('bots.needs.pairedAsk', '{{from}} wants to message {{name}}', {
          from: pairedAskSenderName(need.card),
          name: bot.name
        }),
        Date.parse(need.card.createdAt) || 0,
        () => openPairedAskChat(bot, need.card),
        { status: 'permission', preview: need.card.subject }
      )
  }
}

function itemRow(
  bot: Bot,
  place: InboxPlace,
  item: BotItem,
  seenEventId: string | null
): BotInboxRow {
  return botRow(
    bot,
    place,
    `item:${item.uid}`,
    item.title,
    item.lastActivityAt,
    async () => {
      if (!(await openBotHomeTab(bot))) {
        throw new Error('Bot workspace unavailable')
      }
      openBotItem(bot, item.uid)
    },
    {
      status: 'item',
      preview: item.question?.gist || item.question?.text || item.description || '',
      unread: seenEventId === null ? null : isBotItemUnseen(item, seenEventId),
      children: item.links.flatMap((link) =>
        link.kind === 'dispatch' && (link.state === 'working' || link.state === 'unknown')
          ? [{ id: link.latest ?? link.ref, title: link.title ?? link.ref, state: link.state }]
          : []
      )
    }
  )
}

export const InboxBotReader = memo(function InboxBotReader({
  bot,
  place,
  places,
  now,
  report
}: {
  bot: Bot
  place: InboxPlace
  places: ReadonlyMap<string, InboxPlace>
  now: number
  report: (key: string, read: InboxBotRead) => void
}): null {
  const t = useTranslate()
  const items = useBotItems(bot)
  const { needs } = useBotNow(bot)
  const staleDays = botItemStaleDays(bot.itemsStale)
  const needsItems = items.read?.items.filter(
    (item) => botItemGroupOf(item, staleDays, now) === 'needs_you'
  )
  const itemIds = needsItems?.map((item) => item.uid).join('\n') ?? ''
  const rows = useMemo(() => {
    const displayedItems =
      items.read?.items.filter((item) => itemIds.split('\n').includes(item.uid)) ?? []
    return [
      ...displayedItems.map((item) => itemRow(bot, place, item, items.read?.seenEventId ?? null)),
      ...needs.map((need) => needRow(bot, place, need, places, t))
    ]
  }, [bot, place, places, items.read, itemIds, needs, t])
  const key = inboxKey(place, 'bot', bot.id)
  const partial = items.refreshFailed || items.state !== 'ready'
  useEffect(() => report(key, { rows, partial }), [key, rows, partial, report])
  return null
})

export function mergeInboxRows(
  hostRows: readonly InboxRow[],
  botRows: readonly BotInboxRow[]
): InboxRow[] {
  const rows = new Map(hostRows.map((row) => [row.key, row]))
  const byPane = new Map(
    hostRows.flatMap((row) =>
      row.readPaneKey ? [[inboxKey(row.place, 'pane', row.readPaneKey), row] as const] : []
    )
  )
  for (const botRow of botRows) {
    const existing = botRow.replaces ? rows.get(botRow.replaces) : undefined
    if (existing) {
      rows.set(existing.key, {
        ...existing,
        labels: [...new Set([...existing.labels, ...botRow.labels])]
      })
    } else if (botRow.waiting || botRow.destination.kind === 'chat') {
      const key = botRow.replaces ?? botRow.key
      rows.set(key, {
        ...botRow,
        key,
        waiting: botRow.destination.kind !== 'chat' && botRow.waiting
      })
    }
  }
  const childRowsByParent = new Map<string, InboxRow['children'][number][]>()
  for (const row of rows.values()) {
    const parent = row.parentKey
      ? byPane.get(inboxKey(row.place, 'pane', row.parentKey))
      : undefined
    if (
      parent &&
      !row.completed &&
      row.status !== 'done' &&
      row.status !== 'failed' &&
      row.status !== 'interrupted'
    ) {
      const siblings = childRowsByParent.get(parent.key) ?? []
      siblings.push({ id: row.key, title: row.title, state: row.status })
      childRowsByParent.set(parent.key, siblings)
    }
  }
  return [...rows.values()].map((row) => {
    const children = childRowsByParent.get(row.key)
    return children ? { ...row, children: [...row.children, ...children], completed: false } : row
  })
}
