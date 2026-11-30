import { useSyncExternalStore } from 'react'
import { useAppStore } from '@/store'

type FocusVisit = {
  origin: HTMLElement | null
  sidebarOpen: boolean
  sidebarBody: ReturnType<typeof useAppStore.getState>['sidebarBody']
}

let visit: FocusVisit | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function showInboxForFocus(): boolean {
  return visit !== null
}

export function useInboxSidebarVisit(): boolean {
  return useSyncExternalStore(subscribe, showInboxForFocus)
}

function updateVisit(next: FocusVisit | null): void {
  visit = next
  listeners.forEach((listener) => listener())
}

export function forgetInboxSidebarFocus(): void {
  updateVisit(null)
}

export function restoreInboxSidebarFocus(): boolean {
  const previous = visit
  if (!previous) {
    return false
  }
  updateVisit(null)
  const state = useAppStore.getState()
  state.setSidebarBody(previous.sidebarBody)
  state.setSidebarOpen(previous.sidebarOpen)
  previous.origin?.focus({ preventScroll: true })
  return true
}

export function toggleInboxSidebarFocus(): void {
  const focused = document.activeElement
  if (focused?.closest('[data-sidebar-inbox]') && restoreInboxSidebarFocus()) {
    return
  }
  const state = useAppStore.getState()
  updateVisit({
    origin: focused instanceof HTMLElement ? focused : null,
    sidebarOpen: state.sidebarOpen,
    sidebarBody: state.sidebarBody
  })
  state.setSidebarBody('agents')
  state.setSidebarOpen(true)
  document.querySelector<HTMLElement>('[data-sidebar-inbox-list]')?.focus({ preventScroll: true })
}
