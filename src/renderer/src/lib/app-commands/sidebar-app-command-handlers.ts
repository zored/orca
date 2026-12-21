import { toggleAgentTree } from '@/components/activity/agent-tree/agent-tree-tab'
import { cycleBotItem } from '@/components/bots/items/bot-item-keyboard-cycle'
import { readBotsKeyboardCycleEntries } from '@/components/sidebar/worktree-list/navigation/bots-keyboard-cycle-entries'
import { readSidebarCycleOrigin } from '@/components/sidebar/worktree-list/navigation/sidebar-keyboard-cycle-state'
import {
  activeBotChatLaunchPlace,
  setBotChatLaunchPlace
} from '@/components/bots/bot-chat-launch-place'
import { toggleInboxSidebarFocus } from '@/components/activity/inbox/inbox-sidebar-focus'
import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import { requestVirtualizedScrollAnchorRecord } from '@/lib/list-interaction/virtualized-scrolling/requestVirtualizedScrollAnchorRecord'
import {
  getRenderedLineageChipKeys,
  resolveChildWorkspacesToggleGroupKey
} from '../../components/sidebar/workspace-card/identity/child-workspaces-toggle-target'
import { readRuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { useAppStore } from '@/store'
import { readSidebarRevealTarget } from '@/components/sidebar/sidebar-reveal-target-state'
import { requestScrollToCurrentWorkspaceReveal } from '@/lib/workspace/navigation/scroll-to-current-workspace-status'
import { showWorkspaceListThen } from '@/components/app-rail/app-rail-navigation'
import type { KeybindingActionId } from '../../../../shared/keybindings/types'
import { isNativeChatPromptTarget } from '@/lib/text-input/focus/editable-target'

const ITEM_SHORTCUTS = [
  ['botItem.previous', -1, false],
  ['botItem.next', 1, false],
  ['botItem.previousStatus', -1, true],
  ['botItem.nextStatus', 1, true]
] as const

export function createSidebarAppCommandHandlers({
  claim,
  shortcutTarget,
  creationLayoutActive,
  floatingWorkspaceFocused,
  modalOutsidePalette,
  ignorePalette
}: {
  claim: (actionId: KeybindingActionId, run: () => void) => boolean
  shortcutTarget?: EventTarget | null
  creationLayoutActive: boolean
  floatingWorkspaceFocused: boolean
  modalOutsidePalette: () => string
  ignorePalette: boolean
}): [KeybindingActionId, () => boolean][] {
  const availableBotContext = (): boolean =>
    !creationLayoutActive &&
    !floatingWorkspaceFocused &&
    modalOutsidePalette() === 'none' &&
    !hasVisibleOverlay({ ignoreDismissed: true })
  const openBotLaunch = (action: 'bot.chat.new' | 'bot.home.replace'): boolean => {
    const place = availableBotContext()
      ? activeBotChatLaunchPlace(action === 'bot.chat.new' ? 'side' : 'home')
      : null
    return Boolean(place && claim(action, () => setBotChatLaunchPlace(place)))
  }
  const itemCommands = ITEM_SHORTCUTS.map(
    ([action, direction, changeStatus]): [KeybindingActionId, () => boolean] => [
      action,
      () => {
        if (
          (shortcutTarget instanceof Element && shortcutTarget.closest('[data-bot-item-pane]')) ||
          !availableBotContext()
        ) {
          return false
        }
        const place = activeBotChatLaunchPlace('side')
        return Boolean(
          place &&
          claim(action, () => {
            void cycleBotItem(place.bot, direction, {
              changeStatus,
              focusEditor: isNativeChatPromptTarget(shortcutTarget ?? null)
            })
          })
        )
      }
    ]
  )
  return [
    ...itemCommands,
    [
      'bot.needsYou.first',
      () => {
        if (!availableBotContext()) {
          return false
        }
        const place = activeBotChatLaunchPlace('side')
        if (!place) {
          return false
        }
        return claim('bot.needsYou.first', () => {
          const store = useAppStore.getState()
          const tab = place.workspaceId ? store.getActiveTab(place.workspaceId) : null
          void cycleBotItem(place.bot, 1, {
            chatId: tab?.contentType === 'agent-session' ? tab.entityId : undefined,
            focusEditor: true
          })
        })
      }
    ],
    ['bot.chat.new', () => openBotLaunch('bot.chat.new')],
    ['bot.home.replace', () => openBotLaunch('bot.home.replace')],
    [
      'sidebar.revealCurrent',
      () =>
        readSidebarRevealTarget().section !== 'none' &&
        claim('sidebar.revealCurrent', () => {
          const store = useAppStore.getState()
          store.setSidebarBody('workspaces')
          store.setSidebarOpen(true)
          requestScrollToCurrentWorkspaceReveal()
        })
    ],
    [
      'sidebar.activity.toggle',
      () =>
        !creationLayoutActive &&
        claim('sidebar.activity.toggle', () => {
          const store = useAppStore.getState()
          if (
            showWorkspaceListThen(
              { getState: useAppStore.getState, setState: useAppStore.setState },
              () => store.setSidebarBody('agents')
            )
          ) {
            return
          }
          store.setSidebarBody(
            store.sidebarBody === 'agents' && store.sidebarOpen ? 'workspaces' : 'agents'
          )
          store.setSidebarOpen(true)
        })
    ],
    [
      'view.agentTree',
      () =>
        !creationLayoutActive &&
        modalOutsidePalette() === 'none' &&
        claim('view.agentTree', toggleAgentTree)
    ],
    [
      'sidebar.botNeedsYou.next',
      () => {
        if (creationLayoutActive || modalOutsidePalette() !== 'none') {
          return false
        }
        const entries = readBotsKeyboardCycleEntries()
        const origin = readSidebarCycleOrigin(useAppStore.getState())
        const index = entries.findIndex(
          (entry) =>
            entry.worktreeId === origin.worktreeId &&
            (!origin.executionHostId || entry.executionHostId === origin.executionHostId)
        )
        const next = [...entries.slice(index + 1), ...entries.slice(0, Math.max(0, index))].find(
          (entry) => entry.needsYou
        )
        return Boolean(
          next &&
          claim('sidebar.botNeedsYou.next', () => {
            if (next.open()) {
              requestScrollToCurrentWorkspaceReveal({ highlight: false })
            }
          })
        )
      }
    ],
    [
      'sidebar.inbox.focus',
      () =>
        !creationLayoutActive &&
        modalOutsidePalette() === 'none' &&
        useAppStore.getState().activeView === 'terminal' &&
        claim('sidebar.inbox.focus', toggleInboxSidebarFocus)
    ],
    [
      'sidebar.childWorkspaces.toggle',
      () => {
        const store = useAppStore.getState()
        // Locally controlled dialogs do not set activeModal.
        if (
          modalOutsidePalette() !== 'none' ||
          floatingWorkspaceFocused ||
          hasVisibleOverlay({
            ignoreMatches: '[role="listbox"], [role="menu"]',
            ignoreSelector: ignorePalette ? '[data-slot="command-dialog-content"]' : undefined
          })
        ) {
          return false
        }
        const groupKey = resolveChildWorkspacesToggleGroupKey(
          store,
          getRenderedLineageChipKeys(store, readRuntimeStatuses())
        )
        if (!groupKey) {
          return false
        }
        return claim('sidebar.childWorkspaces.toggle', () => {
          const expanding = store.collapsedGroups.has(groupKey)
          // Match chip-click scroll anchoring to avoid viewport jumps.
          requestVirtualizedScrollAnchorRecord('[data-worktree-sidebar]')
          store.toggleCollapsedGroup(groupKey)
          if (expanding) {
            store.setSidebarOpen(true)
          }
        })
      }
    ]
  ]
}
