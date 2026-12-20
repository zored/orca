import type { StructuredAgentSessionIdleDeath } from '../../../../native-chat/agent-session-wire/observations/structured-agent-session-request-failures'
import type { OrchestrationDb } from '../../db/orchestration-db'
import { readWorkerPresence } from '../../db/worker-presence/worker-presence-store'
import { chatWorkerDispatches } from './chat-worker-error-escalation'
import { readUsageLimitStall } from './chat-worker-usage-limit-stall-read'
import { parsePayload } from './chat-worker-usage-limit-stall-report'
import { presenceReportId, type WorkerTurnStopReportDeps } from './worker-turn-stop-report'
import { observeWorker } from './worker-presence-report'
import {
  isWorkerStartOrStopUndecided,
  observeWorkerEnd
} from '../lifecycle/worker-exit-observation'

function restsAtUsageLimit(db: OrchestrationDb, dispatchId: string): boolean {
  const presence = readWorkerPresence(db, dispatchId)
  if (
    presence?.presence !== 'resting' ||
    !presence.fence?.startsWith('request:') ||
    presence.reportedGeneration === null
  ) {
    return false
  }
  const report = db.getMessageById(presenceReportId(dispatchId, presence.reportedGeneration))
  return parsePayload(report?.payload ?? null)?.failureKind === 'usageLimitReached'
}

/** A chat worker's provider died with no turn running: nothing else tells its coordinator. */
export function reportChatWorkerProviderDeath(
  death: StructuredAgentSessionIdleDeath,
  runtimeId: string,
  deps: WorkerTurnStopReportDeps
): void {
  try {
    const db = deps.getDb()
    if (!db) {
      return
    }
    for (const { dispatch, from } of chatWorkerDispatches(death.sessionId, db)) {
      const worker = db.getWorkerDispatch(dispatch.id)
      if (isWorkerStartOrStopUndecided(worker?.state)) {
        deps.usageLimitStall?.release(dispatch.id)
        continue
      }
      if (worker && !restsAtUsageLimit(db, dispatch.id)) {
        const error = death.reason ?? 'The worker’s agent process exited.'
        observeWorkerEnd(
          db,
          runtimeId,
          dispatch,
          {
            fence: `${death.sessionId}:${death.fence}`,
            from,
            error,
            options: { workerProcessExited: true, terminationReason: 'exited' },
            processExited: true,
            gone: { reason: 'exited', cause: error, lastOutput: undefined }
          },
          deps
        )
        continue
      }
      // Mail starts the chat again, and its next working edge makes a later death news again.
      const stored = observeWorker(
        db,
        { kind: 'local', dispatch },
        {
          presence: 'gone',
          fence: `${death.sessionId}:${death.fence}`,
          legacyStopKey: `exit:${death.sessionId}:${death.fence}`,
          keepUsageLimitDeadline: readUsageLimitStall(db, dispatch.id) !== null,
          gone: {
            from,
            reason: 'exited',
            ...(death.reason ? { cause: death.reason } : {}),
            restartsOnMail: true,
            lastOutput: undefined
          }
        },
        deps
      )
      if (stored) {
        deps.usageLimitStall?.release(dispatch.id)
      }
    }
  } catch (error) {
    console.warn('[orchestration] chat worker exit report failed', death.sessionId, error)
  }
}

/** A person closed a running chat worker: like a closed terminal worker, its Dispatch fails and its
 *  coordinator hears that it is gone, since the worker never reports for itself. */
export function reportChatWorkerClosedByUser(
  closed: { sessionId: string; fence: number },
  runtimeId: string,
  deps: WorkerTurnStopReportDeps
): void {
  try {
    const db = deps.getDb()
    if (!db) {
      return
    }
    for (const { dispatch, from } of chatWorkerDispatches(closed.sessionId, db)) {
      observeWorkerEnd(
        db,
        runtimeId,
        dispatch,
        {
          fence: `${closed.sessionId}:${closed.fence}`,
          from,
          error: "The worker's chat was closed in Orca",
          options: { workerProcessExited: true, terminationReason: 'operator_close' },
          // A worker-stop in flight settles its own stop once its close returns.
          processExited: false,
          gone: { reason: 'lost', cause: 'it was closed in Orca', lastOutput: undefined }
        },
        deps
      )
    }
  } catch (error) {
    console.warn('[orchestration] chat worker close report failed', closed.sessionId, error)
  }
}
