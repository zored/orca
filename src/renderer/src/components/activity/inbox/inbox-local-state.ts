import { useRef, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { inboxRowVersion, type InboxRow } from './inbox-model'

type Mark = { archived?: string; read?: { version: string; value: boolean } }
type Marks = Record<string, Mark>
const STORAGE_KEY = 'orca.activity-inbox.marks.v1'
const SHOW_WORKING_KEY = 'orca.activity-inbox.show-working'

let workingPreference: boolean | undefined
const workingListeners = new Set<() => void>()

function subscribeToWorkingPreference(listener: () => void): () => void {
  workingListeners.add(listener)
  return () => workingListeners.delete(listener)
}

function readWorkingPreference(): boolean {
  if (workingPreference === undefined) {
    try {
      workingPreference = localStorage.getItem(SHOW_WORKING_KEY) === 'true'
    } catch (error) {
      console.warn('Cannot load Activity Inbox working filter', error)
      workingPreference = false
    }
  }
  return workingPreference
}

export function useInboxShowWorking() {
  const t = useTranslate()
  const showWorking = useSyncExternalStore(subscribeToWorkingPreference, readWorkingPreference)
  const setShowWorking = (value: boolean): void => {
    workingPreference = value
    workingListeners.forEach((listener) => listener())
    try {
      localStorage.setItem(SHOW_WORKING_KEY, String(value))
    } catch {
      toast.error(t('activity.inbox.showWorkingFailed', 'Could not save the working filter'))
    }
  }
  return { showWorking, setShowWorking }
}

function readMarks(): Marks {
  try {
    const state: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    if (state && typeof state === 'object' && !Array.isArray(state)) {
      return Object.fromEntries(
        Object.entries(state).filter(
          ([key, mark]) => key.startsWith('[') && mark && typeof mark === 'object'
        )
      )
    }
  } catch (error) {
    console.warn('Cannot load Activity Inbox marks', error)
  }
  return {}
}

export function useInboxMarks() {
  const t = useTranslate()
  const [marks, setMarks] = useState(readMarks)
  const latest = useRef(marks)
  const [restore, setRestore] = useState<Record<string, string | null> | null>(null)
  const change = (next: Marks): void => {
    latest.current = next
    setMarks(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      toast.error(t('activity.inbox.marks.failed', 'Could not save Inbox changes'))
    }
  }
  const archived = (row: InboxRow): boolean => marks[row.key]?.archived === inboxRowVersion(row)
  const markArchive = (rows: readonly InboxRow[], value: boolean): void => {
    const next = { ...marks }
    const undo: Record<string, string | null> = {}
    for (const row of rows) {
      const entry = marks[row.key]
      undo[row.key] = archived(row) ? (entry?.archived ?? null) : null
      next[row.key] = { ...entry, archived: value ? inboxRowVersion(row) : undefined }
    }
    setRestore(undo)
    change(next)
  }
  const undo = (): void => {
    if (!restore) {
      return
    }
    const next = { ...marks }
    for (const [key, archivedVersion] of Object.entries(restore)) {
      next[key] = { ...next[key], archived: archivedVersion ?? undefined }
    }
    setRestore(null)
    change(next)
  }
  const unread = (row: InboxRow): boolean | null => {
    const read = marks[row.key]?.read
    return read?.version === inboxRowVersion(row) ? !read.value : row.unread
  }
  const markRead = (row: InboxRow, value: boolean): void => {
    change({
      ...latest.current,
      [row.key]: { ...latest.current[row.key], read: { version: inboxRowVersion(row), value } }
    })
  }
  return { archived, markArchive, undo, canUndo: restore !== null, unread, markRead }
}
