import { shallowOptionsEqual } from '../../../runtime/agent-session/records/agent-session-record-options'
import {
  launchSyncPending,
  type LaunchOptionsContext
} from './structured-agent-session-launch-options'
import {
  beginChildResetUpdate,
  readPreClearMessageIds,
  recordPreClearMessageIds
} from './structured-agent-session-launch-reset'

export function inheritHomeLaunch(
  context: LaunchOptionsContext,
  sessionId: string,
  input: {
    provider: string
    options: Readonly<Record<string, string>>
    workspaceId: string
    isCurrent: () => boolean
  }
) {
  return context.serialize(sessionId, async () => {
    const { store } = context.deps
    const record = store.getRecord(sessionId)
    if (
      !record ||
      record.location.workspaceId !== input.workspaceId ||
      store.deletedChats.hasSession(sessionId) ||
      store.isSessionUnreadable(sessionId)
    ) {
      throw new Error('Home Chat unavailable.')
    }
    if (context.startFlights.get(sessionId) || launchSyncPending(sessionId)) {
      throw new Error('Home Chat is starting or syncing. Retry once it settles.')
    }
    const previous = record.options ?? {}
    const options = { ...previous }
    const cleared: string[] = []
    // A provider change belongs to the next send, never to the running child.
    if (record.provider === input.provider) {
      for (const key of ['model', 'effort']) {
        const value = input.options[key]
        if (value !== undefined) {
          options[key] = value
        } else if (previous[key] !== undefined) {
          delete options[key]
          cleared.push(key)
        }
      }
    }
    const session = context.sessions.get(sessionId)
    const ids = session && cleared.length ? await readPreClearMessageIds(session) : null
    if (!input.isCurrent()) {
      throw new Error('Home or bot settings changed. Retry the command.')
    }
    const effective = record.provider === input.provider ? options : input.options
    const result = {
      model: effective.model,
      effort: effective.effort,
      fastMode: effective.fastMode
    }
    if (
      record.botLaunchSource === 'bot' &&
      !record.stagedTargetSelection &&
      shallowOptionsEqual(previous, options)
    ) {
      return { changed: false, options: result }
    }
    const rollback = cleared.length
      ? beginChildResetUpdate(session?.child, options, cleared, false)
      : null
    try {
      await store.replaceSessionOptions({
        sessionId,
        fence: record.lease.runtimeFence,
        options,
        inheritBotLaunch: true,
        now: context.now()
      })
    } catch (error) {
      rollback?.()
      throw error
    }
    if (session && ids) {
      recordPreClearMessageIds(session, cleared, ids)
    }
    context.publishRecordNotes(sessionId)
    return { changed: true, options: result }
  })
}
