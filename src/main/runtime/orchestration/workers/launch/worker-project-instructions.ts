import { botOfHomeWorkspace } from '../../../../../shared/bots/bot-homes'
import { projectMatchesRepo } from '../../../../../shared/project/project-repo-match'
import { parseWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import {
  projectInstructionRoot,
  readBoundedProjectInstructions
} from '../../../../bots/bot-project-session-context'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import { OrchestrationError } from '../../orchestration-error'

export async function readWorkerProjectRules(
  runtime: OrcaRuntimeService,
  worktree: { id: string; repoId: string } | undefined,
  repoSelector?: string
): Promise<string | undefined> {
  const projects = runtime.listProjects?.() ?? []
  if (!projects.some((project) => project.config?.instructionsPath)) {
    return undefined
  }
  const store = runtime.requireStore()
  const workspace = worktree ? parseWorkspaceKey(worktree.id) : null
  const folder =
    workspace?.type === 'folder' ? store.getFolderWorkspace?.(workspace.folderWorkspaceId) : null
  const repoId = repoSelector ? (await runtime.showRepo(repoSelector)).id : worktree?.repoId
  const bot = worktree && botOfHomeWorkspace(runtime.bots.list(), worktree.id)
  const projectId = folder?.projectId ?? (bot ? bot.projectId : undefined)
  const project = projectId
    ? projects.find((entry) => entry.id === projectId)
    : projects.find(
        (entry) =>
          repoId &&
          (projectMatchesRepo(entry, repoId) ||
            entry.members?.some((member) => member.repoId === repoId))
      )
  const path = project?.config?.instructionsPath
  if (!project || !path) {
    return undefined
  }
  const root = projectInstructionRoot(project, store)
  const rules =
    root && (await readBoundedProjectInstructions(root, path, { requireComplete: true }))
  if (!rules) {
    throw new OrchestrationError(
      'project_rules_unreadable',
      `Could not read "${path}" for project ${project.displayName} on the worker host.`
    )
  }
  return `=== PROJECT RULES ===\n<project-instructions>\n${rules}\n</project-instructions>`
}
