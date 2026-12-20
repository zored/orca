import type { RuntimeStatus } from '../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import {
  ORCHESTRATION_CONTRACT_RUNTIME_CAPABILITY,
  ORCHESTRATION_FEDERATION_RUNTIME_CAPABILITY,
  ORCHESTRATION_WORKER_CONTEXT_PROFILE_RUNTIME_CAPABILITY
} from '../../../../shared/orchestration/orchestration-runtime-capabilities'
import { orchestrationMigrationData } from '../../../../shared/orchestration/orchestration-rpc-contract'
import type { WorkerContextProfile } from '../../../../shared/rpc-contract/orchestration/orchestration-worker-start-params'
import { OrchestrationError } from '../orchestration-error'

export function requireFederatedWorkerStartCapabilities(
  capabilities: RuntimeStatus['capabilities'],
  serverName: string,
  contextProfile: WorkerContextProfile | undefined
): void {
  if (!capabilities?.includes(ORCHESTRATION_CONTRACT_RUNTIME_CAPABILITY)) {
    throw new OrchestrationError(
      'orchestration_migration_required',
      `Connected server ${serverName} does not support the current orchestration contract. No effects were applied.`,
      orchestrationMigrationData('runtime_capability_missing')
    )
  }
  if (!capabilities?.includes(ORCHESTRATION_FEDERATION_RUNTIME_CAPABILITY)) {
    throw new OrchestrationError(
      'capability_unsupported',
      `Connected server ${serverName} does not support orchestration federation.`
    )
  }
  if (
    contextProfile === 'compact' &&
    !capabilities?.includes(ORCHESTRATION_WORKER_CONTEXT_PROFILE_RUNTIME_CAPABILITY)
  ) {
    throw new OrchestrationError(
      'capability_unsupported',
      `Connected server ${serverName} does not support compact worker context. No effects were applied.`,
      { effectsApplied: false }
    )
  }
}
