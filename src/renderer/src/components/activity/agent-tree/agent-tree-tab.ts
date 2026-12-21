import { create } from 'zustand'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { activateWorkspacesRailItem } from '@/components/app-rail/app-rail-navigation'

type AgentTreeTab = 'closed' | 'background' | 'selected'

export const useAgentTreeTab = create<{ tab: AgentTreeTab }>(() => ({ tab: 'closed' }))

export function openAgentTree(): void {
  useAgentTreeTab.setState({ tab: 'selected' })
  appStoreActions.openActivityPage()
}

export function toggleAgentTree(): void {
  if (
    useAppStore.getState().activeView === 'activity' &&
    useAgentTreeTab.getState().tab === 'selected'
  ) {
    setAgentTreeTab('closed')
    activateWorkspacesRailItem({ getState: useAppStore.getState, setState: useAppStore.setState })
    return
  }
  openAgentTree()
}

export function setAgentTreeTab(tab: AgentTreeTab): void {
  useAgentTreeTab.setState({ tab })
}
