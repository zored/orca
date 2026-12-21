import { expect, it } from 'vitest'
import { findCycleItem, statusOrder } from './bot-item-cycle-order'

it('wraps inside one status in both directions across empty bots and back to the only matching bot', async () => {
  const read = async (i: number) => [['a', 'b'], [], ['c', 'd']][i]!
  expect(await findCycleItem(3, 2, 1, ['needs_you'], read, 'd')).toMatchObject({
    index: 0,
    uid: 'a'
  })
  expect(await findCycleItem(3, 0, -1, ['needs_you'], read, 'a')).toMatchObject({
    index: 2,
    uid: 'd'
  })
  expect(await findCycleItem(3, 0, 1, ['needs_you'], read, 'b')).toMatchObject({
    index: 2,
    uid: 'c'
  })
  expect(await findCycleItem(1, 0, 1, ['needs_you'], read, 'b')).toMatchObject({
    index: 0,
    uid: 'a'
  })
  expect(
    await findCycleItem(3, 0, 1, ['needs_you'], read, undefined, (uid) => uid === 'b')
  ).toMatchObject({ uid: 'b' })
})

it('skips empty statuses across all bots before wrapping, excluding closed items', async () => {
  const order = statusOrder('stale', 1)
  expect(order).toEqual(['needs_you', 'working', 'waiting', 'planned', 'snoozed', 'stale'])
  expect(statusOrder('needs_you', -1)[0]).toBe('stale')
  expect(
    await findCycleItem(2, 0, 1, order, async (index, status) =>
      status === 'waiting' && index === 1 ? ['w'] : []
    )
  ).toMatchObject({ index: 1, status: 'waiting', uid: 'w' })
})
