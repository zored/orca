import { randomUUID } from 'node:crypto'
import { closeStructuredAgentSessionChild } from '../../agent-session/lifecycle/structured-agent-session-close'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { chatWorkerDispatches } from '../../orchestration/workers/turn-stops/chat-worker-error-escalation'
import { observeStructuredSession } from '../../orchestration/terminal-authority/structured-sessions/structured-worker-authority'
import { InvalidArgumentError } from '../core'
import { collectBotSessionIds } from './bots-delete-cleanup'
import { stopWorkerAndHelpers } from './orchestration/worker/worker-stop'

export async function stopBotAgents(runtime: OrcaRuntimeService, botId: string) {
  const bot = runtime.bots.list().find((entry) => entry.id === botId)
  if (!bot) {
    throw new InvalidArgumentError(`No bot with id ${botId} on this host.`)
  }
  await runtime.ensureStructuredAgentSessionHost()
  const sessions = collectBotSessionIds(bot)
  const db = runtime.getExistingOrchestrationDb()
  const workers = new Set(
    db
      ?.listDispatchesCreatedByAny({ orcaSessionIds: sessions, paneKeys: [] }, 0)
      .map(({ id }) => id)
  )
  const stopped = new Set<string>()
  const incomplete = new Map<string, string>()
  for (const id of sessions) {
    const assigned = db ? chatWorkerDispatches(id, db) : []
    for (const { dispatch } of assigned) {
      workers.add(dispatch.id)
    }
    if (assigned.some(({ dispatch }) => db?.getWorkerDispatch(dispatch.id))) {
      continue
    }
    if (observeStructuredSession(id).status === 'exited') {
      continue
    }
    try {
      const outcome = await closeStructuredAgentSessionChild(id, { runtime, skipBotHandover: true })
      if (outcome.stopped) {
        stopped.add(id)
      } else {
        incomplete.set(id, outcome.reason ?? 'The chat could not confirm its stop.')
      }
    } catch (error) {
      incomplete.set(id, error instanceof Error ? error.message : String(error))
    }
  }
  const requestId = randomUUID()
  for (const id of workers) {
    try {
      const receipt = await stopWorkerAndHelpers(runtime, id, {
        callerFingerprint: 'host:bot-stop',
        requestId: `bot-stop:${requestId}:${id}`,
        method: 'bots.stop',
        payloadHash: botId
      })
      if (receipt.state === 'stopped' && !receipt.alreadySettled) {
        stopped.add(id)
      } else if (!receipt.alreadySettled) {
        incomplete.set(id, receipt.lastError ?? receipt.reason ?? `Worker state: ${receipt.state}.`)
      }
      if (receipt.helperStopError || receipt.helperWarning) {
        incomplete.set(id, (receipt.helperStopError ?? receipt.helperWarning)!)
      }
      for (const helper of receipt.helpers ?? []) {
        if (helper.outcome === 'stopped') {
          stopped.add(helper.dispatchId)
        } else if (helper.outcome !== 'already_finished') {
          incomplete.set(
            helper.dispatchId,
            helper.lastError ?? `Helper outcome: ${helper.outcome}.`
          )
        }
      }
    } catch (error) {
      incomplete.set(id, error instanceof Error ? error.message : String(error))
    }
  }
  return {
    stopped: [...stopped],
    incomplete: [...incomplete].map(([id, reason]) => ({ id, reason }))
  }
}
