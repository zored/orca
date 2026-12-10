import type { AgentJournalRenderItem } from '../../../shared/agent-session/journal/agent-session-journal-types'

export type JournalStatusPosition = { sequence: number; sequenceIndex: number; ordinal: number }
export type JournalStatusItem = { item: AgentJournalRenderItem; position: JournalStatusPosition }
export type JournalStatusItemSelection =
  | { kind: 'boundary'; raw?: true }
  | { kind: 'clear' }
  | { kind: 'next-execution-turn'; after: JournalStatusPosition }
  | {
      kind: 'turns'
      root?: true
      floor?: number
      before?: number
      beforePosition?: JournalStatusPosition
      maxRows?: number
      first?: true
      direction?: 'asc' | 'desc'
    }
  /** Newest first, or oldest first from `after`; fromPerson leaves out another agent's messages. */
  | {
      kind: 'users'
      floor?: number
      unknown?: true
      fromPerson?: true
      after?: JournalStatusPosition
      before?: JournalStatusPosition
      maxRows?: number
    }
  | { kind: 'assistant-prose'; floor?: number; turnItemId?: string }
  | { kind: 'async-question-candidates'; floor?: number }
  | { kind: 'assistant-exists' }
  | { kind: 'prompt' }
  | { kind: 'pending-prompts'; floor?: number }
  | { kind: 'scoped-statuses'; turnItemId: string; floor?: number }
  | {
      kind: 'reply-boundaries'
      turnItemId: string
      before: JournalStatusPosition
      afterOrdinal?: number
      floor?: number
    }
  | ({ kind: 'tools'; after: JournalStatusPosition } & (
      | { running?: true; turnItemId?: never; before?: never }
      | { running?: never; turnItemId: string; before?: JournalStatusPosition }
    ))

export function compareJournalStatusPositions(a: JournalStatusPosition, b: JournalStatusPosition) {
  return a.sequence - b.sequence || a.sequenceIndex - b.sequenceIndex || a.ordinal - b.ordinal
}

export function* newestCandidates(
  ...populations: Iterable<JournalStatusItem>[]
): Iterable<JournalStatusItem> {
  const iterators = populations.map((items) => items[Symbol.iterator]())
  const next = iterators.map((iterator) => iterator.next())
  for (;;) {
    let winner = -1
    next.forEach((candidate, index) => {
      if (
        !candidate.done &&
        (winner === -1 ||
          compareJournalStatusPositions(candidate.value.position, next[winner]!.value!.position) >
            0)
      ) {
        winner = index
      }
    })
    if (winner === -1) {
      return
    }
    yield next[winner]!.value!
    next[winner] = iterators[winner]!.next()
  }
}
