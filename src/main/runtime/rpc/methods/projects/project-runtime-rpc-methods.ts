import { defineMethod, InvalidArgumentError, notShared } from '../../core'
import { ownerOnly } from '../bots-caller-gates'
import { refuseWindowsDriveGitMembers } from '../../../repositories/windows-drive-folder-exemption'
import { projectRepoResultVisibilityForClient } from '../../workspace-client-views/repo-visibility-projection'
import { getHostProjectSecretBindingStore } from '../../../../credentials/project-secrets/host-project-secret-binding-store'
import {
  ProjectList,
  ProjectInstructionsSet,
  ProjectReadInlineIcons,
  ProjectHostSetupClone,
  ProjectHostSetupCreate,
  ProjectHostSetupDelete,
  ProjectHostSetupExistingFolder,
  ProjectHostSetupUpdate,
  ProjectSecretBindingDelete,
  ProjectSecretBindingSet,
  ProjectSecretBindingsList,
  ProjectSecretsReadinessCheck,
  ProjectUpdate
} from '../../../../../shared/rpc-contract/projects/project-runtime-params'
import {
  projectCatalogIcons,
  readCatalogIcons
} from '../../workspace-client-views/deferred-catalog-icons'
import {
  projectInstructionRoot,
  readBoundedProjectInstructions
} from '../../../../bots/bot-project-session-context'

export const PROJECT_RUNTIME_METHODS = [
  defineMethod({
    name: 'project.list',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectList,
    handler: (params, { runtime }) => {
      runtime.enrichMissingRepoGitRemoteIdentities?.()
      const { rows, ...icons } = projectCatalogIcons(
        runtime.listProjects(),
        params.deferInlineIcons
      )
      return { projects: rows, ...icons }
    }
  }),
  defineMethod({
    name: 'project.readInlineIcons',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectReadInlineIcons,
    handler: ({ ids }, { runtime }) =>
      readCatalogIcons([...runtime.listVisibleRepos(), ...runtime.listProjects()], ids)
  }),
  defineMethod({
    name: 'project.instructions.set',
    ...notShared('settings-write'),
    params: ProjectInstructionsSet,
    handler: async ({ projectId, path }, { runtime, callerScope, plugin }) => {
      if (plugin || callerScope?.kind === 'bot-share' || callerScope?.kind === 'mobile') {
        throw new InvalidArgumentError('Only the project owner can edit the rules file path.')
      }
      const findProject = () => {
        const project = runtime.listProjects().find((entry) => entry.id === projectId)
        if (!project) {
          throw new InvalidArgumentError(`No project with id ${projectId} on this host.`)
        }
        return project
      }
      if (path !== null) {
        const store = runtime.requireStore()
        const root = projectInstructionRoot(findProject(), store)
        if (!root) {
          throw new InvalidArgumentError(
            'This project has no rules file root on the selected host.'
          )
        }
        if (!(await readBoundedProjectInstructions(root, path, { requireComplete: true }))) {
          throw new InvalidArgumentError(
            `Cannot read a non-empty rules file of at most 32 KiB at "${path}" inside the project root on this host.`
          )
        }
        if (projectInstructionRoot(findProject(), store) !== root) {
          throw new InvalidArgumentError(
            'The project root changed. Save the rules file path again.'
          )
        }
      }
      const { instructionsPath: _previous, ...config } = findProject().config ?? {}
      const project = runtime.updateProject(projectId, {
        config: path === null ? config : { ...config, instructionsPath: path }
      })
      return { project }
    }
  }),
  defineMethod({
    name: 'project.update',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectUpdate,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the host owner can update project configuration.')
      // Members are validated before any write; a Git member never sources from a Windows drive.
      await refuseWindowsDriveGitMembers(
        params.updates.members,
        (repoId) => context.runtime.requireStore?.().getRepo(repoId)?.path
      )
      return {
        project: context.runtime.updateProject(params.projectId, params.updates)
      }
    }
  }),
  defineMethod({
    name: 'projectHostSetup.list',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, { runtime }) => {
      runtime.enrichMissingRepoGitRemoteIdentities?.()
      return { setups: runtime.listVisibleProjectHostSetups() }
    }
  }),
  defineMethod({
    name: 'projectHostSetup.create',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectHostSetupCreate,
    handler: (params, { runtime }) => ({
      result: runtime.createProjectHostSetup(params)
    })
  }),
  defineMethod({
    name: 'projectHostSetup.setupExistingFolder',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectHostSetupExistingFolder,
    handler: async (params, context) => ({
      result: projectRepoResultVisibilityForClient(
        await context.runtime.setupProjectExistingFolder(params),
        context
      )
    })
  }),
  defineMethod({
    name: 'projectHostSetup.clone',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectHostSetupClone,
    handler: async (params, context) => ({
      result: projectRepoResultVisibilityForClient(
        await context.runtime.setupProjectClone(params),
        context
      )
    })
  }),
  defineMethod({
    name: 'projectHostSetup.update',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectHostSetupUpdate,
    handler: async (params, context) => ({
      result: projectRepoResultVisibilityForClient(
        await context.runtime.updateProjectHostSetup(params),
        context
      )
    })
  }),
  defineMethod({
    name: 'projectHostSetup.delete',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectHostSetupDelete,
    handler: (params, context) => ({
      result: projectRepoResultVisibilityForClient(
        context.runtime.deleteProjectHostSetup(params),
        context
      )
    })
  }),
  defineMethod({
    name: 'project.listSecretBindings',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectSecretBindingsList,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the host owner can inspect project secret bindings.')
      return {
        bindings: await getHostProjectSecretBindingStore().listSummaries(params.projectId)
      }
    }
  }),
  defineMethod({
    name: 'project.setSecretBinding',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectSecretBindingSet,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the host owner can modify project secret bindings.')
      const project = context.runtime.listProjects().find((entry) => entry.id === params.projectId)
      return {
        binding: await getHostProjectSecretBindingStore().setBinding(
          params,
          project?.config?.secretConnectors ?? {}
        )
      }
    }
  }),
  defineMethod({
    name: 'project.deleteSecretBinding',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectSecretBindingDelete,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the host owner can delete project secret bindings.')
      return {
        deleted: await getHostProjectSecretBindingStore().deleteBinding(
          params.projectId,
          params.name
        )
      }
    }
  }),
  defineMethod({
    name: 'project.checkSecretsReadiness',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectSecretsReadinessCheck,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the host owner can check project secret readiness.')
      const project = context.runtime.listProjects().find((entry) => entry.id === params.projectId)
      return getHostProjectSecretBindingStore().checkReadiness({
        projectId: params.projectId,
        declarations: params.declarations,
        connectors: project?.config?.secretConnectors,
        fresh: params.fresh
      })
    }
  })
]
