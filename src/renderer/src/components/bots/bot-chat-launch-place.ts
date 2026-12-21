import { create } from 'zustand'
import { useAppStore } from '@/store'
import { readBots, readBotsEnabled } from '@/lib/bot-catalog'
import { getActiveSidebarWorkspaceId } from '../../../../shared/workspace/identity/workspace-scope'
import { findBotByWorkspace } from './bot-workspace'
import type { Bot } from '../../../../shared/bot-types'

type BotChatLaunchPlace = { bot: Bot; workspaceId?: string; mode: 'side' | 'home' }

export const useBotChatLaunchPlace = create<{ place: BotChatLaunchPlace | null }>(() => ({
  place: null
}))

export function setBotChatLaunchPlace(place: BotChatLaunchPlace | null): void {
  useBotChatLaunchPlace.setState({ place })
}

export function activeBotChatLaunchPlace(
  mode: BotChatLaunchPlace['mode']
): BotChatLaunchPlace | null {
  const state = useAppStore.getState()
  if (state.activeView !== 'terminal' || !readBotsEnabled()) {
    return null
  }
  const workspaceId =
    state.activeWorktreeId ?? getActiveSidebarWorkspaceId(state.activeWorkspaceKey, null)
  const bot = findBotByWorkspace(
    readBots(),
    workspaceId,
    state.activeWorkspaceExecutionHostId ?? undefined
  )
  return bot ? { bot, workspaceId: workspaceId ?? undefined, mode } : null
}
