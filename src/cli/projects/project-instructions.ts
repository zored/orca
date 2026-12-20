import type { Project } from '../../shared/project/project-types'
import { getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { resolveProjectIdSelector } from './project-selector'

export const PROJECT_INSTRUCTIONS_HANDLERS: Record<string, CommandHandler> = {
  'project instructions set': async ({ flags, client, json }) => {
    const selector = getRequiredStringFlag(flags, 'project')
    if (flags.has('path') === flags.has('clear')) {
      throw new RuntimeClientError('invalid_argument', 'Pass exactly one of --path and --clear.')
    }
    const path = flags.has('clear') ? null : getRequiredStringFlag(flags, 'path').trim()
    const projectId = await resolveProjectIdSelector(client, selector)
    const result = await client.call<{ project: Project }>('project.instructions.set', {
      projectId,
      path
    })
    printResult(result, json, ({ project }) =>
      path === null
        ? `Cleared the rules file for ${project.displayName}.`
        : `Set the rules file for ${project.displayName} to ${project.config?.instructionsPath}.`
    )
  }
}
