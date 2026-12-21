import { BOT_ITEM_GROUP_IDS, type BotItemGroupId } from '../../../../../shared/bots/bot-item-groups'

export type ActiveStatus = Exclude<BotItemGroupId, 'closed'>
const active = BOT_ITEM_GROUP_IDS.filter((id) => id !== 'closed')

export function statusOrder(selected: ActiveStatus, direction: 1 | -1): ActiveStatus[] {
  const start = active.indexOf(selected)
  return active.map(
    (_, index) => active[(start + direction * (index + 1) + active.length) % active.length]!
  )
}

export async function findCycleItem(
  count: number,
  start: number,
  direction: 1 | -1,
  statuses: readonly ActiveStatus[],
  read: (index: number, status: ActiveStatus) => Promise<string[]>,
  current?: string,
  preferred?: (uid: string) => boolean
) {
  for (const status of statuses) {
    for (let step = 0; step < count + (current ? 1 : 0); step++) {
      const index = (start + step * direction + count) % count
      const uids = await read(index, status)
      const here = step === 0 && current ? uids.indexOf(current) : -1
      const edge = direction === 1 ? 0 : uids.length - 1
      const uid =
        (step === 0 && preferred ? uids.find(preferred) : undefined) ??
        uids[here < 0 ? edge : here + direction]
      if (uid) {
        return { index, status, uid, walk: { uids, total: uids.length } }
      }
    }
  }
  return null
}
