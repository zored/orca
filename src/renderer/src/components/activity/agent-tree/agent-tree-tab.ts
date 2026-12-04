import { create } from 'zustand'
import { useAppStore } from '@/store'

type AgentTreeTab = 'closed' | 'background' | 'selected'

export const useAgentTreeTab = create<{ tab: AgentTreeTab }>(() => ({ tab: 'closed' }))

export function openAgentTree(): void {
  useAgentTreeTab.setState({ tab: 'selected' })
  useAppStore.getState().openActivityPage()
}

export function setAgentTreeTab(tab: AgentTreeTab): void {
  useAgentTreeTab.setState({ tab })
}
