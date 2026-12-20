import type { Project, ProjectUpdateArgs } from '../../../../../../shared/project/project-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { OrcaHooks } from '../../../../../../shared/workspace-setup/orca-yaml-hook-types'
import { ProjectMembersSection } from './ProjectMembersSection'
import { ProjectEnvVarsSection } from './ProjectEnvVarsSection'
import { ProjectSecretConnectorsSection } from './ProjectSecretConnectorsSection'
import { ProjectSecretsSection } from './ProjectSecretsSection'
import { ProjectInstructionsSection } from './ProjectInstructionsSection'

type ProjectConfigurationSectionsProps = {
  repo: Repo
  project: Project | null
  selectedHostId: ExecutionHostId
  yamlHooks: OrcaHooks | null
  updateProject?: (
    projectId: string,
    updates: ProjectUpdateArgs['updates']
  ) => void | Promise<unknown>
  forceVisible?: boolean
}

export function ProjectConfigurationSections({
  repo,
  project,
  selectedHostId,
  yamlHooks,
  updateProject,
  forceVisible = false
}: ProjectConfigurationSectionsProps): React.JSX.Element | null {
  if (!project || !updateProject) {
    return null
  }
  return (
    <>
      <ProjectInstructionsSection
        key={`${project.id}:${selectedHostId}:${project.config?.instructionsPath ?? ''}`}
        project={project}
        hostId={selectedHostId}
      />
      <ProjectMembersSection
        repo={repo}
        project={project}
        updateProject={updateProject}
        forceVisible={forceVisible}
      />
      <ProjectEnvVarsSection
        project={project}
        updateProject={updateProject}
        forceVisible={forceVisible}
      />
      <ProjectSecretConnectorsSection
        project={project}
        updateProject={updateProject}
        forceVisible={forceVisible}
      />
      <ProjectSecretsSection
        project={project}
        yamlHooks={yamlHooks}
        updateProject={updateProject}
        forceVisible={forceVisible}
      />
    </>
  )
}
