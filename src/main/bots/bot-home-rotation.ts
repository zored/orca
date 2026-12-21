import {
  contextTokensFromUsage,
  type AgentSessionContextUsage
} from '../../shared/agent-session/conversation-context/agent-session-context-usage'
import { selectStructuredAgentContextUsage } from '../../shared/agent-session/conversation-context/structured-agent-session-context-usage'
import type { AgentJournalTurnLifecycle } from '../../shared/agent-session/journal/agent-journal-turn-lifecycle'
import { botHomeIdleMinutes } from '../../shared/bots-global-settings'
import type { Bot } from '../../shared/bot-types'
import { botHome, botHomes, type BotHomeOf } from '../../shared/bots/bot-home-of'
import { journalSqlReads } from '../native-chat/agent-session-journal/journal-sql-reads'
import type { StructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-host'
import { hasPairedServerCards } from '../runtime/orchestration/db/federation/paired-server-asks-store'
import { isHostShuttingDown } from '../startup/quit/host-shutdown-state'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { runtimeBotChats } from './bot-chat-session'
import { reportBotHomeReplacementFailure } from './bot-home-save'
import { botHomeRootOf } from './bot-home-chat-name'

const ROTATE_AT_TOKENS = 200_000
const ROTATION_SKIPPED = new Error('Home Chat no longer eligible for rotation')

export function botHomeRotationDeadline(
  turn: AgentJournalTurnLifecycle | null,
  { used }: AgentSessionContextUsage,
  idleMinutes: number
): number | null {
  const tokens =
    used?.kind === 'report'
      ? used.usedTokens
      : used?.kind === 'estimate'
        ? contextTokensFromUsage(used.usage)
        : 0
  return tokens >= ROTATE_AT_TOKENS &&
    (turn?.state === 'completed' || turn?.state === 'interrupted') &&
    turn.completedAt !== undefined
    ? turn.completedAt + idleMinutes * 60_000
    : null
}

export async function readBotHomeContextPercentage(
  host: StructuredAgentSessionHost,
  sessionId: string
): Promise<number | undefined> {
  const { journalDatabase, store } = host.deps
  if (
    !store.getConversation(sessionId) ||
    (await journalDatabase.sessionEpoch(sessionId)) === null
  ) {
    return undefined
  }
  const facts = await journalSqlReads(journalDatabase.readers, sessionId).contextUsage()
  const context = selectStructuredAgentContextUsage([], facts)
  return context && context.usedTokens !== null ? context.percentage : undefined
}

export function startBotHomeRotation(
  runtime: OrcaRuntimeService,
  host: StructuredAgentSessionHost
): () => void {
  if (host.deps.store.readOnly) {
    return () => {}
  }
  let stopped = false
  const active = new Set<string>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const failedAt = new Map<string, number>()
  const now = host.deps.now ?? Date.now
  const rootOf = botHomeRootOf(host)
  const enabled = () => !stopped && !isHostShuttingDown() && runtime.bots.enabled()

  const deadline = async (sessionId: string): Promise<number | null> => {
    const { journalDatabase, store } = host.deps
    if (
      !enabled() ||
      !store.getConversation(sessionId) ||
      (await journalDatabase.sessionEpoch(sessionId)) === null
    ) {
      return null
    }
    const reads = journalSqlReads(journalDatabase.readers, sessionId)
    const [turn, usage] = await Promise.all([reads.newestTurn(), reads.contextUsage()])
    const idleMinutes = botHomeIdleMinutes(
      runtime.requireStore().getSettings().botHomeRotateIdleMinutes
    )
    return (turn?.completedAt ?? 0) > (failedAt.get(sessionId) ?? 0)
      ? botHomeRotationDeadline(turn, usage, idleMinutes)
      : null
  }

  const canSaveOrClose = async (bot: Bot, sessionId: string): Promise<boolean> => {
    const items = await runtime.botItems.existingStore(false)
    const db = runtime.getExistingOrchestrationDb()
    if (
      (db && hasPairedServerCards(db, bot.id)) ||
      (
        await items?.list({
          botId: bot.id,
          chatIds: [rootOf(sessionId)],
          statuses: ['needs_you'],
          skipCounts: true,
          limit: 1
        })
      )?.items.length
    ) {
      return false
    }
    const work = await host.currentWork(sessionId)
    return enabled() && !work.working() && !work.owesAnySend() && !work.hasActionablePrompt()
  }

  const cancel = (sessionId: string): void => {
    clearTimeout(timers.get(sessionId))
    timers.delete(sessionId)
  }
  const check = async (bot: Bot, of: BotHomeOf, sessionId: string): Promise<void> => {
    if (active.has(sessionId)) {
      return
    }
    active.add(sessionId)
    cancel(sessionId)
    try {
      const due = await deadline(sessionId)
      if (due === null || !enabled()) {
        return
      }
      const remaining = due - now()
      if (remaining > 0) {
        const timer = setTimeout(() => refresh(sessionId), Math.min(remaining, 2_147_483_647))
        timer.unref()
        timers.set(sessionId, timer)
        return
      }
      if (!(await canSaveOrClose(bot, sessionId))) {
        return
      }
      await runtimeBotChats(runtime)
        .reset(bot.id, of, undefined, 'current', sessionId, async (phase) => {
          const latest = runtime.bots.list().find((entry) => entry.id === bot.id)
          const dueNow = phase === 'before-save' ? await deadline(sessionId) : now()
          if (
            !latest ||
            botHome(latest, of) !== sessionId ||
            dueNow === null ||
            dueNow > now() ||
            !(await canSaveOrClose(latest, sessionId))
          ) {
            throw ROTATION_SKIPPED
          }
        })
        .catch(async (error: unknown) => {
          if (error !== ROTATION_SKIPPED) {
            failedAt.set(sessionId, now())
            await reportBotHomeReplacementFailure(host, sessionId, error)
          }
        })
    } finally {
      active.delete(sessionId)
    }
  }
  const refresh = (onlySessionId?: string): void => {
    if (onlySessionId) {
      cancel(onlySessionId)
    }
    if (!enabled()) {
      return
    }
    const homes = runtime.bots
      .list()
      .flatMap((bot) => botHomes(bot).map((home) => ({ bot, ...home })))
    if (!onlySessionId) {
      const sessionIds = new Set(homes.map(({ sessionId }) => sessionId))
      for (const sessionId of failedAt.keys()) {
        if (!sessionIds.has(sessionId)) {
          failedAt.delete(sessionId)
        }
      }
    }
    for (const { bot, of, sessionId } of homes) {
      if (!onlySessionId || sessionId === onlySessionId) {
        void check(bot, of, sessionId).catch((error: unknown) =>
          console.error('[bots] Could not check Home Chat rotation', sessionId, error)
        )
      }
    }
  }
  const stopSettings = runtime.requireStore().onSettingsChanged?.((updates) => {
    if ('botHomeRotateIdleMinutes' in updates || 'botsEnabled' in updates) {
      timers.forEach((_timer, sessionId) => cancel(sessionId))
      refresh()
    }
  })
  host.subscribeTurnCompletions({
    id: 'bot-home-rotation',
    onObserved: (sessionId, running) => {
      if (running) {
        cancel(sessionId)
      }
    },
    emit: (event) => {
      if (event.type === 'end') {
        stopped = true
        stopSettings?.()
        timers.forEach((_timer, sessionId) => cancel(sessionId))
      } else if (event.type === 'completion') {
        refresh(event.completion.sessionId)
      }
    }
  })
  refresh()
  return refresh
}
