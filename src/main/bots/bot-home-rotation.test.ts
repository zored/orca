import { expect, it } from 'vitest'
import type { AgentJournalTurnLifecycle } from '../../shared/agent-session/journal/agent-journal-turn-lifecycle'
import { botHomeRotationDeadline } from './bot-home-rotation'

it('requires both 200,000 provider-counted tokens and a full configured idle interval', () => {
  const turn: AgentJournalTurnLifecycle = {
    turnId: 'ended',
    state: 'completed',
    completedAt: 100_000
  }
  const usage = {
    used: {
      kind: 'estimate' as const,
      capturedAt: 100_000,
      usage: {
        inputTokens: 100_000,
        cacheReadInputTokens: 100_000,
        cacheCreationInputTokens: 0,
        outputTokens: 1
      }
    }
  }
  expect(botHomeRotationDeadline(turn, usage, 5)).toBe(400_000)
  expect(botHomeRotationDeadline(turn, usage, 1)).toBe(160_000)
  expect(botHomeRotationDeadline({ ...turn, state: 'running' }, usage, 5)).toBeNull()
  expect(
    botHomeRotationDeadline(
      turn,
      {
        used: { kind: 'percentage', percentage: 99, capturedAt: 100_000 }
      },
      5
    )
  ).toBeNull()
  expect(
    botHomeRotationDeadline(
      turn,
      {
        used: { ...usage.used, usage: { ...usage.used.usage, inputTokens: 99_999 } }
      },
      5
    )
  ).toBeNull()
})
