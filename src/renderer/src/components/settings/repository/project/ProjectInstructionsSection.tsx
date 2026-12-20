import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { appStoreActions } from '@/store/actions'
import { getProjectCloneCheckTarget } from '@/store/projects/project-host-routing'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { Project } from '../../../../../../shared/project/project-types'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { Label } from '../../../ui/label'
import { SettingsGroup } from '../../section-layout/SettingsGroup'

export function ProjectInstructionsSection({
  project,
  hostId
}: {
  project: Project
  hostId: ExecutionHostId
}): React.JSX.Element {
  const t = useTranslate()
  const initial = project.config?.instructionsPath ?? ''
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [loaded, setLoaded] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const target = useMemo(() => getProjectCloneCheckTarget(hostId), [hostId])
  const inputId = useId()
  useEffect(() => {
    if (!target) {
      return
    }
    const controller = new AbortController()
    void callRuntimeRpc<{ projects: Project[] }>(target, 'project.list', { deferInlineIcons: true })
      .then(({ projects }) => {
        if (controller.signal.aborted) {
          return
        }
        const owned = projects.find((entry) => entry.id === project.id)
        if (!owned) {
          throw new Error(
            t(
              'settings.project.instructions.noProject',
              'This project is unavailable on the selected host.'
            )
          )
        }
        const path = owned.config?.instructionsPath ?? ''
        setSaved(path)
        setValue(path)
        setLoaded(true)
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : String(failure))
        }
      })
    return () => controller.abort()
  }, [project.id, t, target])
  const save = (): void => {
    if (!target || !loaded || pending || value.trim() === saved) {
      return
    }
    setPending(true)
    setError(null)
    void callRuntimeRpc<{ project: Project }>(target, 'project.instructions.set', {
      projectId: project.id,
      path: value.trim() || null
    })
      .then(({ project: updatedProject }) => {
        const path = updatedProject.config?.instructionsPath ?? ''
        setValue(path)
        setSaved(path)
        return appStoreActions.fetchRepos({
          runtimeEnvironmentId: target.kind === 'environment' ? target.environmentId : null,
          throwOnError: true
        })
      })
      .catch((failure: unknown) =>
        setError(failure instanceof Error ? failure.message : String(failure))
      )
      .finally(() => setPending(false))
  }
  return (
    <SettingsGroup title={t('settings.project.instructions.title', 'Project rules')}>
      <form
        className="space-y-2 py-3.5"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Label htmlFor={inputId}>
          {t('settings.project.instructions.path', 'Rules file path')}
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id={inputId}
            value={value}
            className="h-9"
            placeholder={t('settings.project.instructions.examplePath', 'AGENTS.md')}
            aria-describedby={`${inputId}-description`}
            aria-invalid={error !== null}
            disabled={pending || !loaded}
            onChange={(event) => setValue(event.target.value)}
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={pending || !loaded || value.trim() === saved}
          >
            {t('common.save', 'Save')}
          </Button>
        </div>
        <p id={`${inputId}-description`} className="text-settings-detail text-muted-foreground">
          {target
            ? t(
                'settings.project.instructions.hint',
                'Enter a file path relative to the project root on this host. Clear the field to remove it.'
              )
            : t(
                'settings.project.instructions.noServer',
                'Connect to this project’s Orca server to edit the rules file.'
              )}
        </p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </form>
    </SettingsGroup>
  )
}
