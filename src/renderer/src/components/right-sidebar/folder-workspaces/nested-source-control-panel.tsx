import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { errorMessage } from '../../../../../shared/errors/error-message'
import {
  parseRoutableExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type {
  NestedSourceControlDiffRequest,
  NestedSourceControlSnapshot
} from '../../../../../shared/folder-workspaces/nested-source-control'
import { FOLDER_WORKTREE_CARD_CLASS } from './folder-worktree-section-header'

type Props = {
  worktree: string
  hostId: ExecutionHostId | null
  folderPath: string
  refreshers?: Set<() => void>
}

type ReadState<T> = { value: T; error?: never } | { error: string; value?: never }

export function NestedSourceControlPanel(props: Props) {
  return (
    <NestedSourceControl
      key={JSON.stringify([props.hostId, props.worktree, props.folderPath])}
      {...props}
    />
  )
}

function NestedSourceControl({ worktree, hostId, refreshers }: Props) {
  const t = useTranslate()
  const host = parseRoutableExecutionHostId(hostId)
  const environmentId = host?.kind === 'runtime' ? host.environmentId : null
  const [reload, setReload] = useState({ force: false })
  const [snapshot, setSnapshot] = useState<ReadState<NestedSourceControlSnapshot>>()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const [selection, setSelection] = useState<NestedSourceControlDiffRequest>()
  const [patch, setPatch] = useState<ReadState<string>>()
  const refresh = useCallback(() => {
    setSelection(undefined)
    setPatch(undefined)
    setReload({ force: true })
  }, [])

  useEffect(() => {
    refreshers?.add(refresh)
    return () => {
      refreshers?.delete(refresh)
    }
  }, [refreshers, refresh])

  useEffect(() => {
    const onFocus = () => setReload({ force: false })
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  useEffect(() => {
    const request = new AbortController()
    void callRuntimeRpc<NestedSourceControlSnapshot>(
      runtimeTargetForOwnerEnvironment(environmentId),
      'folderWorkspace.nestedSourceControl',
      { worktree, refresh: reload.force },
      { timeoutMs: 60_000, signal: request.signal }
    ).then(
      (value) => {
        if (!request.signal.aborted) {
          setSnapshot({ value })
        }
      },
      (error: unknown) => {
        if (!request.signal.aborted) {
          setSnapshot({ error: errorMessage(error) })
        }
      }
    )
    return () => request.abort()
  }, [environmentId, reload, worktree])

  useEffect(() => {
    if (!selection) {
      return
    }
    const request = new AbortController()
    void callRuntimeRpc<string>(
      runtimeTargetForOwnerEnvironment(environmentId),
      'folderWorkspace.nestedSourceControl',
      { worktree, diff: selection },
      { signal: request.signal }
    ).then(
      (value) => {
        if (!request.signal.aborted) {
          setPatch({ value })
        }
      },
      (error: unknown) => {
        if (!request.signal.aborted) {
          setPatch({ error: errorMessage(error) })
        }
      }
    )
    return () => request.abort()
  }, [environmentId, selection, worktree])

  const refreshLabel = t('auto.components.right.sidebar.SourceControl.refreshAll', 'Refresh all')
  return (
    <section className="min-w-0 space-y-2 p-2">
      <div className="flex items-center justify-between px-2">
        <h2 className="text-xs font-medium">
          {t('auto.fork.nestedSourceControl.title', 'Nested repositories')}
        </h2>
        {!refreshers && (
          <Button
            size="icon"
            variant="ghost"
            aria-label={refreshLabel}
            title={refreshLabel}
            onClick={refresh}
          >
            <RefreshCw className="size-3.5" />
          </Button>
        )}
      </div>
      {!snapshot && (
        <p role="status" className="px-2 text-xs text-muted-foreground">
          {t('auto.fork.nestedSourceControl.scanning', 'Checking nested repositories…')}
        </p>
      )}
      {snapshot?.error && (
        <p role="alert" className="px-2 text-xs break-words text-destructive">
          {snapshot.error}
        </p>
      )}
      {snapshot?.value?.truncated && (
        <p role="status" className="px-2 text-xs text-muted-foreground">
          {t(
            'auto.fork.nestedSourceControl.limit',
            'Scan limit reached. Some repositories may be missing.'
          )}
        </p>
      )}
      {snapshot?.value && !snapshot.value.truncated && snapshot.value.repositories.length === 0 && (
        <p className="px-2 text-xs text-muted-foreground">
          {t('auto.fork.nestedSourceControl.clean', 'No changes in nested repositories.')}
        </p>
      )}
      {snapshot?.value?.repositories.map((repo) => (
        <details
          key={repo.path}
          open={expanded.has(repo.path)}
          className={`group ${FOLDER_WORKTREE_CARD_CLASS}`}
          onToggle={(event) => {
            const { open } = event.currentTarget
            setExpanded((current) => {
              if (current.has(repo.path) === open) {
                return current
              }
              const next = new Set(current)
              if (open) {
                next.add(repo.path)
              } else {
                next.delete(repo.path)
              }
              return next
            })
          }}
        >
          <summary className="flex cursor-pointer list-none items-center gap-1.5 p-2 text-xs hover:bg-accent">
            <ChevronRight aria-hidden="true" className="size-3 shrink-0 group-open:rotate-90" />
            <span className="min-w-0 flex-1 truncate font-medium" title={repo.path}>
              {repo.path}
            </span>
            {repo.error ? (
              <span className="text-destructive">
                {t('auto.fork.nestedSourceControl.readError', 'Read failed')}
              </span>
            ) : (
              <span className="tabular-nums text-muted-foreground">{repo.changes.length}</span>
            )}
          </summary>
          {repo.error && <p className="p-2 text-xs break-words text-destructive">{repo.error}</p>}
          {expanded.has(repo.path) &&
            repo.changes.map((change) => {
              const selected = selection?.repository === repo.path && selection.path === change.path
              return (
                <div key={change.path}>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-expanded={selected}
                    title={change.path}
                    className="w-full justify-start gap-1.5 px-2 text-xs"
                    onClick={() => {
                      setPatch(undefined)
                      setSelection(
                        selected ? undefined : { repository: repo.path, path: change.path }
                      )
                    }}
                  >
                    <span className="shrink-0 font-mono whitespace-pre text-muted-foreground">
                      {change.xy}
                    </span>
                    <span className="truncate">{change.path}</span>
                  </Button>
                  {selected &&
                    (patch?.value ? (
                      <pre className="scrollbar-sleek max-h-80 overflow-auto border-t border-border p-2 font-mono text-xs">
                        {patch.value}
                      </pre>
                    ) : (
                      <p
                        role={patch?.error ? 'alert' : 'status'}
                        className="p-2 text-xs break-words text-muted-foreground"
                      >
                        {patch?.error ??
                          (patch
                            ? t('auto.fork.nestedSourceControl.noDiff', 'No diff for this file.')
                            : t('auto.fork.nestedSourceControl.loadingDiff', 'Loading diff…'))}
                      </p>
                    ))}
                </div>
              )
            })}
        </details>
      ))}
    </section>
  )
}
