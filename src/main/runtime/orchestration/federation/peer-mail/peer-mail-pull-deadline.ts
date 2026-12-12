import { waitForPromiseWithSignal } from '../../../../../shared/concurrency/abort-signal-reason'
import { withTimeout } from '../../../../../shared/concurrency/promise-timeout-fallback'
import { RemoteRuntimeClientError } from '../../../../../shared/remote-runtime/remote-runtime-client-error'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import type { OrchestrationEnvironmentTransport } from '../environment-transport'
import { remoteServerName } from '../remote-owned/remote-owned-reads'

// Allow for queueing, the 35s pull and a 15s ack or 20s hold-back wait.
const PULL_ATTEMPT_TIMEOUT_MS = 90_000
const LOOKUP_TIMEOUT_MS = 15_000

export function pullServerName(
  runtime: Pick<OrcaRuntimeService, 'resolveOrchestrationWorkerServer'>,
  environmentId: string
): Promise<string> {
  return withTimeout(remoteServerName(runtime, environmentId), LOOKUP_TIMEOUT_MS, environmentId)
}

export async function serverRemoved(
  transport: () => OrchestrationEnvironmentTransport | null,
  environmentId: string
): Promise<boolean> {
  const has = Promise.resolve().then(() => transport()?.hasEnvironment?.(environmentId))
  return (await withTimeout(has, LOOKUP_TIMEOUT_MS, true)) === false
}

export async function withPullDeadline(
  attempt: (signal: AbortSignal) => Promise<void>
): Promise<void> {
  const deadline = new AbortController()
  const timer = setTimeout(() => {
    deadline.abort(new RemoteRuntimeClientError('runtime_timeout', 'Worker report pull timed out.'))
  }, PULL_ATTEMPT_TIMEOUT_MS)
  timer.unref?.()
  try {
    await waitForPromiseWithSignal(attempt(deadline.signal), deadline.signal)
  } finally {
    clearTimeout(timer)
  }
}
