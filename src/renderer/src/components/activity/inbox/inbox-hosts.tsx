import { memo, useEffect, useMemo, useState } from 'react'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { subscribeRuntimeRpc } from '@/runtime/rpc/subscriptions/runtime-rpc-subscribe'
import {
  getRuntimeEnvironmentRevision,
  onRuntimeEnvironmentRevisionsChanged
} from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { subscribeRuntimeHostContactRegained } from '@/runtime/hosts/connections/runtime-host-contact-regained'
import { selectExecutionHostDisplayLabel } from '@/runtime/hosts/display/execution-host-display-label'
import { subscribeStructuredAgentSessionStatus } from '@/runtime/native-chat/requests/structured-agent-session-subscriptions'
import { applyAgentSessionStatusEvent } from '../../../../../shared/agent-session/view/agent-session-status-snapshot-fold'
import {
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { hostScopeCensusIsComplete } from '../../../../../shared/execution-host/runtime-listing-host-scope'
import type { RuntimeTerminalListResult } from '../../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type { RuntimeWorktreePsResult } from '../../../../../shared/worktree/catalog/runtime-worktree-contracts'
import {
  inboxPlace,
  type InboxCoverage,
  type InboxPlace,
  type InboxRow,
  type InboxSnapshot,
  type InboxSource
} from './inbox-model'
import { snapshotInboxRows } from './inbox-rows'

export type InboxHostRead = {
  rows: readonly InboxRow[]
  places: readonly InboxPlace[]
  coverage: InboxCoverage
  workspaces: readonly {
    place: InboxPlace
    workspace: RuntimeWorktreePsResult['worktrees'][number]
  }[]
}

const keptSnapshots = new Map<string, { revision: number; snapshot: InboxSnapshot }>()
const getAppState = useAppStore.getState

export function useInboxSources(): InboxSource[] {
  const environments = useAppStoreKey('runtimeEnvironments')
  const settings = useAppStoreKey('settings')
  const [revision, setRevision] = useState(0)
  useEffect(() => onRuntimeEnvironmentRevisionsChanged(() => setRevision((value) => value + 1)), [])
  return useMemo(() => {
    const state = { ...getAppState(), settings }
    const label = (hostId: ExecutionHostId) => selectExecutionHostDisplayLabel(state, hostId)
    const known: InboxSource[] = environments.map(({ id }) => {
      const hostId = toRuntimeExecutionHostId(id)
      return {
        key: hostId,
        hostId,
        label: label(hostId),
        target: { kind: 'environment', environmentId: id },
        revision: getRuntimeEnvironmentRevision(id) ?? revision
      }
    })
    return isWebClientLocation()
      ? known
      : [
          {
            key: 'local',
            hostId: 'local',
            label: label('local'),
            target: { kind: 'local' },
            revision: 0
          },
          ...known
        ]
  }, [environments, revision, settings])
}

function cachedSnapshot(source: InboxSource): InboxSnapshot {
  const kept = keptSnapshots.get(source.key)
  return kept?.revision === source.revision ? kept.snapshot : {}
}

function hostRead(
  source: InboxSource,
  snapshot: InboxSnapshot,
  coverage: InboxCoverage
): InboxHostRead {
  const state = useAppStore.getState()
  const labelOf = (hostId: ExecutionHostId) =>
    selectExecutionHostDisplayLabel(state, hostId, {
      sshEnvironmentId: source.target.kind === 'environment' ? source.target.environmentId : null
    })
  const rows = snapshotInboxRows(source, snapshot, labelOf)
  const places = new Map<string, InboxPlace>([[source.key, source]])
  for (const row of rows) {
    places.set(row.place.key, row.place)
  }
  for (const id of [
    ...(snapshot.workspaces?.hostScope?.hostIds ?? []),
    ...(snapshot.terminals?.hostScope?.hostIds ?? [])
  ]) {
    const place = inboxPlace(source, id, labelOf)
    places.set(place.key, place)
  }
  const workspaces = (snapshot.workspaces?.worktrees ?? []).map((workspace) => ({
    place: inboxPlace(source, workspace.hostId, labelOf),
    workspace
  }))
  return { rows, places: [...places.values()], coverage, workspaces }
}

export function readCachedInboxHost(source: InboxSource): InboxHostRead {
  const snapshot = cachedSnapshot(source)
  return hostRead(source, snapshot, Object.keys(snapshot).length ? 'stale' : 'loading')
}

function followInboxHost(source: InboxSource, report: (read: InboxHostRead) => void): () => void {
  let stopped = false
  let generation = 0
  let snapshot = cachedSnapshot(source)
  let eventsLive = false
  let chatsLive = false
  let listsReady = false
  let listsPartial = false
  let failed = false
  let eventsFailed = false
  let chatsFailed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let publishTimer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let queued = false
  let detach: (() => void)[] = []

  const publishNow = (): void => {
    publishTimer = undefined
    if (stopped) {
      return
    }
    const hasData = Object.keys(snapshot).length > 0
    const coverage =
      failed || eventsFailed || chatsFailed
        ? eventsLive || chatsLive || listsReady
          ? 'partial'
          : hasData
            ? 'stale'
            : 'offline'
        : !eventsLive || !chatsLive || !listsReady
          ? hasData
            ? 'stale'
            : 'loading'
          : listsPartial
            ? 'partial'
            : 'live'
    if (hasData) {
      keptSnapshots.set(source.key, { revision: source.revision, snapshot })
    }
    report(hostRead(source, snapshot, coverage))
  }

  const publish = (): void => {
    publishTimer ??= setTimeout(publishNow, 75)
  }

  const scheduleRead = (delay = 450): void => {
    queued = true
    if (timer === undefined && !controller) {
      timer = setTimeout(() => {
        timer = undefined
        void refresh()
      }, delay)
    }
  }

  const refresh = async (): Promise<void> => {
    if (stopped || controller) {
      return
    }
    queued = false
    const active = new AbortController()
    controller = active
    const options = {
      background: true,
      timeoutMs: 15000,
      signal: active.signal,
      expectedEnvironmentPairingRevision: source.revision || undefined
    }
    const [workspaces, terminals] = await Promise.allSettled([
      callRuntimeRpc<RuntimeWorktreePsResult>(
        source.target,
        'worktree.ps',
        { limit: 500, includeAgentWait: true },
        options
      ),
      callRuntimeRpc<RuntimeTerminalListResult>(
        source.target,
        'terminal.list',
        { limit: 500, includeVisualLayouts: false },
        options
      )
    ])
    if (stopped || controller !== active) {
      return
    }
    controller = undefined
    listsReady = workspaces.status === 'fulfilled' || terminals.status === 'fulfilled'
    failed = !listsReady
    listsPartial =
      workspaces.status === 'rejected' ||
      terminals.status === 'rejected' ||
      [workspaces, terminals].some(
        (result) =>
          result.status === 'fulfilled' &&
          (result.value.truncated || !hostScopeCensusIsComplete(result.value.hostScope))
      )
    snapshot = {
      ...snapshot,
      ...(workspaces.status === 'fulfilled' ? { workspaces: workspaces.value } : {}),
      ...(terminals.status === 'fulfilled' ? { terminals: terminals.value } : {})
    }
    publish()
    if (queued) {
      scheduleRead()
    }
  }

  const restart = (): void => {
    const epoch = ++generation
    const current = () => !stopped && epoch === generation
    detach.splice(0).forEach((stop) => stop())
    controller?.abort()
    controller = undefined
    eventsLive = false
    chatsLive = false
    listsReady = false
    failed = false
    eventsFailed = false
    chatsFailed = false
    const install = (subscription: { unsubscribe: () => void }): void => {
      if (current()) {
        detach.push(subscription.unsubscribe)
      } else {
        subscription.unsubscribe()
      }
    }
    const lostEvents = (): void => {
      if (current()) {
        eventsLive = false
        eventsFailed = true
        listsReady = false
        publish()
      }
    }
    const lostChats = (): void => {
      if (current()) {
        chatsLive = false
        chatsFailed = true
        publish()
      }
    }
    void subscribeRuntimeRpc(
      source.target,
      'runtime.clientEvents.subscribe',
      {},
      {
        onEvent: (event) => {
          if (!current() || !event || typeof event !== 'object' || !('type' in event)) {
            return
          }
          switch (event.type) {
            case 'ready':
              eventsLive = true
              eventsFailed = false
              scheduleRead(0)
              break
            case 'end':
              lostEvents()
              break
            case 'agentListChanged':
            case 'worktreeRowsChanged':
            case 'worktreesChanged':
            case 'workspaceMetadataSet':
            case 'reposChanged':
            case 'sidebarInputsChanged':
            case 'terminalSideEffects':
            case 'worktreeTerminalSleepState':
            case 'sshStateChanged':
              scheduleRead()
              break
          }
        },
        onError: lostEvents,
        onClose: lostEvents
      }
    ).then(install, lostEvents)
    void subscribeStructuredAgentSessionStatus(
      source.target,
      (event) => {
        if (!current()) {
          return
        }
        if (event.type === 'end') {
          lostChats()
          return
        }
        const chats = new Map(event.type === 'snapshot' ? undefined : snapshot.chats)
        applyAgentSessionStatusEvent(chats, event)
        snapshot = { ...snapshot, chats }
        chatsLive = true
        chatsFailed = false
        publish()
      },
      lostChats,
      lostChats
    ).then(install, lostChats)
    scheduleRead(0)
    publish()
  }

  restart()
  const stopReconnect =
    source.target.kind === 'environment'
      ? subscribeRuntimeHostContactRegained(source.target.environmentId, restart)
      : useAppStore.subscribe((state, previous) => {
          if (
            state.tabsByWorktree !== previous.tabsByWorktree ||
            state.agentStatusByPaneKey !== previous.agentStatusByPaneKey
          ) {
            scheduleRead()
          }
        })
  return () => {
    stopped = true
    clearTimeout(timer)
    clearTimeout(publishTimer)
    controller?.abort()
    detach.splice(0).forEach((stop) => stop())
    stopReconnect()
  }
}

export const InboxHostReader = memo(function InboxHostReader({
  source,
  report,
  attempt
}: {
  source: InboxSource
  report: (key: string, read: InboxHostRead) => void
  attempt: number
}): null {
  useEffect(
    () =>
      followInboxHost(source, (read) =>
        report(JSON.stringify([source.key, source.revision]), read)
      ),
    [source, report, attempt]
  )
  return null
})
