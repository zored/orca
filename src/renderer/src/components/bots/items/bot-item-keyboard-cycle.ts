import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { botRefKey } from '@/lib/bot-hosts'
import { isBotHostDown } from '@/lib/bot-host-views'
import { routeBotOpen } from '@/lib/workspace/ownership/route-bot-open'
import { readBotsKeyboardCycleEntries } from '@/components/sidebar/worktree-list/navigation/bots-keyboard-cycle-entries'
import {
  botPeoplePicker,
  botItemsWhoseParams,
  type BotChatPersonPick,
  type BotItemsWhose
} from '../../../../../shared/bots/bot-chat-people'
import {
  BOT_ITEM_NO_FILTER,
  botItemInChats,
  type BotItemGroups,
  botItemStaleDays,
  filterBotItems,
  groupBotItems,
  type BotItemFilter
} from '../../../../../shared/bots/bot-item-groups'
import type { Bot } from '../../../../../shared/bot-types'
import { openBotItem, runBotItemLinkOpen } from './bot-item-open'
import { botItemsListCall } from './use-bot-items'
import { findCycleItem, statusOrder, type ActiveStatus } from './bot-item-cycle-order'
import { botItemGroupName } from '../../../../../shared/bots/bot-item-status-name'

export function botItemCyclePerson(
  bot: Bot,
  whose: BotItemsWhose
): BotChatPersonPick | null | undefined {
  if (whose === 'default') {
    return null
  }
  if (whose === 'everyone' || whose === 'owner') {
    return { kind: whose }
  }
  const { person } = botItemsWhoseParams(whose)
  return botPeoplePicker(bot, null)?.find(
    ({ pick }) => pick.kind === 'person' && pick.person.accountId === person
  )?.pick
}

async function readGroups(bot: Bot, filter: BotItemFilter, whose: BotItemsWhose) {
  const call = botItemsListCall(bot, filter.chatIds, whose)
  const first = await call({})
  return groupBotItems(
    filterBotItems(first.items, filter),
    botItemStaleDays(bot.itemsStale),
    Date.now(),
    first.seenEventId
  )
}

export function cycleBotItem(
  source: Bot,
  direction: 1 | -1,
  options: {
    uid?: string
    selected?: ActiveStatus
    changeStatus?: boolean
    focusEditor?: boolean
    chatId?: string
    filter?: BotItemFilter
    whose?: BotItemsWhose
  }
): Promise<void> {
  const {
    uid,
    selected = 'needs_you',
    changeStatus,
    focusEditor,
    chatId,
    whose = 'default'
  } = options
  const filter = changeStatus
    ? { ...(options.filter ?? BOT_ITEM_NO_FILTER), needsYou: false }
    : (options.filter ?? BOT_ITEM_NO_FILTER)
  const bots = readBotsKeyboardCycleEntries().flatMap(({ bot }) => (bot ? [bot] : []))
  let start = bots.findIndex((bot) => botRefKey(bot) === botRefKey(source))
  if (start < 0) {
    start = bots.push(source) - 1
  }
  return runBotItemLinkOpen(
    [
      'item-edge',
      botRefKey(source),
      uid ?? '',
      direction,
      selected,
      Number(changeStatus ?? false),
      chatId ?? ''
    ],
    async (signal, openPage) => {
      const groups = new Map<number, BotItemGroups | null>()
      const preferred = new Set<string>()
      const edge = await findCycleItem(
        bots.length,
        start,
        changeStatus ? 1 : direction,
        changeStatus ? statusOrder(selected, direction) : [selected],
        async (index, status) => {
          const bot = bots[index]!
          if (
            signal.aborted ||
            isBotHostDown(bot.hostId) ||
            botItemCyclePerson(bot, whose) === undefined
          ) {
            return []
          }
          if (!groups.has(index)) {
            groups.set(
              index,
              await readGroups(bot, index === start ? filter : BOT_ITEM_NO_FILTER, whose).catch(
                (error: unknown) => {
                  if (!signal.aborted) {
                    toast.error(
                      translate('bots.items.cycleReadFailed', 'Could not read tasks for {{bot}}.', {
                        bot: bot.name
                      })
                    )
                    console.warn('[bots] item shortcut: failed to read the next bot’s items', error)
                  }
                  return null
                }
              )
            )
          }
          const items = groups.get(index)?.[status] ?? []
          if (index === start && chatId) {
            for (const item of items) {
              if (botItemInChats(item, [chatId])) {
                preferred.add(item.uid)
              }
            }
          }
          return items.map((item) => item.uid)
        },
        changeStatus ? undefined : uid,
        chatId ? (id) => preferred.has(id) : undefined
      )
      if (!edge || signal.aborted) {
        return
      }
      const bot = bots[edge.index]!
      const cycle = {
        filter: edge.index === start ? filter : BOT_ITEM_NO_FILTER,
        whose,
        walk: edge.walk,
        status: edge.status,
        focusEditor
      }
      if (changeStatus) {
        toast.info(botItemGroupName(edge.status, translate))
      }
      if (edge.index !== start && routeBotOpen(bot, { kind: 'item', uid: edge.uid, cycle })) {
        return
      }
      if (edge.index === start || openPage(bot)) {
        openBotItem(bot, edge.uid, undefined, cycle)
      }
    },
    { supersede: true }
  )
}
