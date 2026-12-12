import { afterEach, expect, it, vi } from 'vitest'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../../../../../shared/orchestration/orchestration-runtime-capabilities'
import { OrcaRuntimeService } from '../../../../orca-runtime'
import { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import { createRootDispatch } from '../../../../orchestration/db/root-dispatch-test-fixture'
import { openRemoteRunLink } from '../../../../orchestration/db/remote-owned/remote-run-links'
import { reserveRemotePlacement } from '../../../../orchestration/db/remote-owned/remote-placements'
import { createOrchestrationRpcHarness } from '../rpc-test-harness'
import { RpcDispatcher } from '../../../dispatcher'
import { ORCHESTRATION_METHODS } from '../orchestration'

const pairing = 'fingerprint_home'
const paired = {
  environmentId: 'env_s',
  name: 'Build Box',
  peerFingerprint: 'fingerprint_server',
  homePeerFingerprint: pairing
}

afterEach(() => {
  vi.useRealTimers()
})

it('retries stalled paired mail and delivers one report despite a late pull and a lost ack', async () => {
  vi.useFakeTimers()
  const harness = createOrchestrationRpcHarness()
  const server = harness.setup(false)
  const dispatcher = new RpcDispatcher({ runtime: server.runtime, methods: ORCHESTRATION_METHODS })
  const pulls = new AbortController()
  const calls = new Map<string, number>()
  const late = Promise.withResolvers<void>()
  const retry = Promise.withResolvers<void>()
  const attempts: (AbortSignal | undefined)[] = []
  const firstNeverSettles = async (method: string): Promise<void> => {
    calls.set(method, (calls.get(method) ?? 0) + 1)
    if (calls.get(method) === 1) {
      await new Promise(() => {})
    }
  }
  const runtime = new OrcaRuntimeService(null, undefined, {
    orchestrationEnvironmentTransport: {
      resolve: async () => {
        await firstNeverSettles('resolve')
        return paired
      },
      hasEnvironment: async () => {
        await firstNeverSettles('hasEnvironment')
        return true
      },
      call: async (_selector, method, params, _timeout, _envelope, _revision, send) => {
        if (method === 'status.get' || method === 'orchestration.peerMailAck') {
          await firstNeverSettles(method)
        }
        if (method === 'status.get') {
          return {
            id: method,
            ok: true,
            result: server.runtime.getStatus(),
            _meta: { runtimeId: server.runtime.getRuntimeId() }
          }
        }
        const response = await dispatcher.dispatch(
          {
            id: method,
            authToken: 'home',
            method,
            params,
            orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION
          },
          {
            authenticatedCallerFingerprint: pairing,
            pairedDeviceId: 'device_home',
            clientKind: 'runtime',
            signal: pulls.signal
          }
        )
        if (method === 'orchestration.peerMailPull') {
          attempts.push(send?.signal)
          if (attempts.length === 1) {
            await late.promise
          } else if (attempts.length === 2) {
            await retry.promise
          }
        }
        return response
      }
    }
  })
  const home = new OrchestrationDb(':memory:')
  runtime.setOrchestrationDb(home)
  const run = home.createRun({
    objective: 'Build the project',
    coordinatorHandle: 'term_coordinator',
    coordinatorPaneKey: null
  })
  const link = openRemoteRunLink(home, run.id, paired)
  const peer = server.db.admitPeerRun({
    peerFingerprint: pairing,
    peerRun: { runId: run.id, conversationId: link.conversation_id, label: 'Home' }
  })
  const task = server.db.createTask({ runId: peer.run_id, spec: 'Build' })
  reserveRemotePlacement(home, {
    link,
    taskId: task.id,
    requestKey: 'remote-start',
    create: { spec: 'Build' },
    creator: { kind: 'system' }
  })
  const dispatchId = createRootDispatch(server.db, task.id, 'term_worker').id
  const report = server.db.insertMessage({
    from: 'term_worker',
    to: `run:${peer.run_id}`,
    subject: 'Done',
    body: 'Build finished.',
    type: 'worker_done',
    payload: JSON.stringify({ taskId: task.id, dispatchId, outcome: 'succeeded' }),
    runId: peer.run_id,
    senderDispatchId: dispatchId
  })
  try {
    runtime.ensureOrchestrationPeerMailRelay()
    await vi.waitFor(() => expect(calls.get('resolve')).toBeGreaterThan(0))

    await vi.advanceTimersByTimeAsync(50_000)
    await vi.waitFor(() => expect(attempts).toHaveLength(1))
    expect(attempts[0]?.aborted).toBe(false)
    expect(home.getMessageById(report.id)).toBeUndefined()

    await vi.advanceTimersByTimeAsync(120_000)
    await vi.waitFor(() => expect(attempts).toHaveLength(2))
    runtime.ensureOrchestrationPeerMailRelay(paired.environmentId)
    runtime.ensureOrchestrationPeerMailRelay(paired.environmentId)
    late.resolve()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(attempts).toHaveLength(2)
    expect(attempts[0]?.aborted).toBe(true)
    expect(home.getMessageById(report.id)).toBeUndefined()

    const mailbox = `run:${run.id}`
    const waitForReport = () =>
      runtime.waitForMessage(mailbox, { typeFilter: ['worker_done'], timeoutMs: 100_000 })
    const firstWake = waitForReport()
    retry.resolve()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(home.getMessageById(report.id)).toMatchObject({ type: 'worker_done' })
    await expect(firstWake).resolves.toBeTypeOf('object')
    expect(server.db.listPendingFederationRelay(link.conversation_id, 'to_home')).not.toEqual([])

    const secondWake = waitForReport()
    await vi.advanceTimersByTimeAsync(100_000)
    await expect(secondWake).resolves.toBe('timed_out')
    expect(home.getUnreadMessages(mailbox, ['worker_done'])).toMatchObject([{ id: report.id }])
    expect(server.db.listPendingFederationRelay(link.conversation_id, 'to_home')).toEqual([])
    expect(calls.get('status.get')).toBeGreaterThan(1)
  } finally {
    runtime.stopOrchestrationFederationRelay()
    pulls.abort()
    home.close()
    harness.cleanup()
  }
})
