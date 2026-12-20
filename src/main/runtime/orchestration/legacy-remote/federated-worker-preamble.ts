import type { FederationAttachStartInput } from '../../../../shared/rpc-contract/orchestration/orchestration-federation-start-params'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { buildDispatchPreamble } from '../workers/launch/worker-dispatch-preamble'
import { readWorkerProjectRules } from '../workers/launch/worker-project-instructions'
import { resolveDeliveryDispatchCliTarget } from '../workers/launch/orchestration-cli-command'

export async function buildFederatedWorkerPreamble(
  runtime: OrcaRuntimeService,
  params: FederationAttachStartInput,
  worktree: { id: string; repoId: string },
  terminalHandle: string,
  agent: string | null | undefined
): Promise<string> {
  const projectInstructions = await readWorkerProjectRules(runtime, worktree)
  return buildDispatchPreamble({
    taskId: params.taskId,
    dispatchId: params.dispatchId,
    taskSpec: params.taskSpec,
    contextProfile: params.contextProfile,
    projectInstructions,
    coordinatorHandle: 'Run home (relayed by Orca)',
    workerHandle: terminalHandle,
    devMode: params.devMode,
    // Enforce the execution host's nesting cap using its own setting.
    canDispatchSubWorkers: (params.depth ?? 1) < runtime.getNestedWorkerMaxDepth(),
    subWorkersInOwnRun: true,
    ...(await resolveDeliveryDispatchCliTarget(runtime, terminalHandle, {
      recheckLiveForeground: Boolean(params.terminal),
      fallbackAgent: params.terminal ? null : agent
    }))
  })
}
