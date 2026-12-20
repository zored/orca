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
  BOT_ITEM_GROUP_IDS,
  botItemStaleDays,
  filterBotItems,
  groupBotItems,
  type BotItemFilter
} from '../../../../../shared/bots/bot-item-groups'
import type { Bot } from '../../../../../shared/bot-types'
import { openBotItem, runBotItemLinkOpen } from './bot-item-open'
import { botItemsListCall } from './use-bot-items'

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

async function readEdge(
  bot: Bot,
  direction: 1 | -1,
  filter: BotItemFilter,
  whose: BotItemsWhose,
  signal: AbortSignal
) {
  const call = botItemsListCall(bot, filter.chatIds, whose)
  const first = await call({})
  const items = [...first.items]
  let cursor = first.nextClosedCursor
  while (direction === -1 && !filter.needsYou && cursor && !signal.aborted) {
    const page = await call({ closedCursor: cursor, closedOnly: true })
    if (page.nextClosedCursor === cursor) {
      throw new Error(
        translate(
          'bots.items.repeatedClosedCursor',
          'The bot returned the same Closed items page cursor.'
        )
      )
    }
    items.push(...page.items)
    cursor = page.nextClosedCursor
  }
  const groups = groupBotItems(
    filterBotItems(items, filter),
    botItemStaleDays(bot.itemsStale),
    Date.now(),
    first.seenEventId
  )
  const order = direction === 1 ? BOT_ITEM_GROUP_IDS : BOT_ITEM_GROUP_IDS.toReversed()
  const section = order.find((id) => groups[id].length > 0)
  if (!section) {
    return null
  }
  const uids = groups[section].map((item) => item.uid)
  const uid = uids.at(direction === 1 ? 0 : -1)!
  const total =
    section === 'closed' && cursor
      ? Math.max(uids.length, (first.counts.done ?? 0) + (first.counts.canceled ?? 0))
      : uids.length
  return { uid, walk: { uids, total } }
}

export function cycleBotItem(
  source: Bot,
  sourceUid: string,
  direction: 1 | -1,
  filter: BotItemFilter,
  whose: BotItemsWhose
): Promise<void> {
  const bots = readBotsKeyboardCycleEntries().flatMap(({ bot }) => (bot ? [bot] : []))
  const start = bots.findIndex((bot) => botRefKey(bot) === botRefKey(source))
  if (start === -1 || filter.chatIds?.length === 0) {
    return Promise.resolve()
  }
  return runBotItemLinkOpen(
    ['item-edge', botRefKey(source), sourceUid, direction],
    async (signal, openPage) => {
      for (let step = 1; step < bots.length && !signal.aborted; step++) {
        const bot = bots[(start + direction * step + bots.length) % bots.length]!
        if (isBotHostDown(bot.hostId) || botItemCyclePerson(bot, whose) === undefined) {
          continue
        }
        const edge = await readEdge(bot, direction, filter, whose, signal).catch(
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
        if (!edge || signal.aborted) {
          continue
        }
        const cycle = { filter, whose, walk: edge.walk }
        if (routeBotOpen(bot, { kind: 'item', uid: edge.uid, cycle })) {
          return
        }
        if (openPage(bot)) {
          openBotItem(bot, edge.uid, undefined, cycle)
          return
        }
      }
    }
  )
}
