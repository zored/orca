import * as rightSidebarVisibility from '@/components/right-sidebar/visibility/right-sidebar-visibility'
import { runBuiltInOrReplacement } from '@/lib/plugins/commands/plugin-command-replacements'
import { isFloatingWorkspacePanelFocused } from '@/components/floating-terminal/workspace/floating-workspace-terminal-actions'
import { requestScrollToCurrentWorkspaceRevealAndRename } from '@/lib/workspace/navigation/scroll-to-current-workspace-status'
import { toast } from 'sonner'
import { readSidebarRevealTarget } from '@/components/sidebar/sidebar-reveal-target-state'
import { workspaceRenameUnsupportedReason } from './workspace-rename-target'
import { setShowSleepingWorkspacesKeepingActiveRow } from '@/components/sidebar/worktree-list/controls/sleeping-workspaces-visibility'
import { showTerminalShortcutCaptureNotification } from '@/lib/notifications/terminal-shortcut-capture-notification'
import { canNavigateWorktreeHistory } from '../../app-shell/chrome/titlebar-worktree-history-controls'
import { TOGGLE_WORKSPACE_BOARD_EVENT } from '../../components/sidebar/workspace-board/surface/useWorkspaceBoardPanel'
import { requestTerminalTabRename } from '../../components/tab-bar/terminal-tabs/terminal-tab-rename-request'
import { useAppStore } from '../../store/index'
import { showWorkspaceListThen } from '../../components/app-rail/app-rail-navigation'
import { isWorkspaceBoardAvailable } from '../../../../shared/settings/workspace-board-availability'
import type { usePluginCommands } from '@/store/plugins/catalog/plugin-contribution-catalog'
import { isGitRepoKind } from '../../../../shared/repository/repo-kind'
import { openPluginsFromShortcut } from '@/components/app-rail/open-plugins-shortcut'
import { resolveActiveTabRenameTarget } from './active-tab-rename-target'
import { createPluginsSettingsShortcutHandler } from './plugin-settings-shortcut-handler'
import {
  canGoBackWorktreeHistory,
  canGoForwardWorktreeHistory
} from '@/store/slices/ui/workspace-navigation-history'
import type {
  KeybindingActionId,
  KeybindingContext,
  PhysicalModifierToken
} from '../../../../shared/keybindings/types'
import { shortcutPlatform } from '../../app-shell/chrome/app-window-chrome'
import '../../hooks/app-commands/use-app-shortcut-actions'
import type { useAppShortcutActions } from '../../hooks/app-commands/use-app-shortcut-actions'

import { createSidebarAppCommandHandlers } from './sidebar-app-command-handlers'

type AppStoreState = ReturnType<typeof useAppStore.getState>

// Share dispatch between KeyboardEvent and synthetic double-tap input.
export type ShortcutDispatchInput = {
  isComposing?: boolean
  altGraph?: boolean
  key?: string
  code?: string
  altKey?: boolean
  metaKey?: boolean
  ctrlKey?: boolean
  shiftKey?: boolean
  doubleTapModifier?: PhysicalModifierToken
  target: EventTarget | null
  defaultPrevented: boolean
  preventDefault: () => void
}

export type AppShortcutActions = ReturnType<typeof useAppShortcutActions>

export type AppShortcutState = {
  activeView: AppStoreState['activeView']
  activeWorktreeId: AppStoreState['activeWorktreeId']
  actions: AppShortcutActions
  creationLayoutActive: boolean
  /** From the keybinding snapshot: false keeps floating chords and maximize inert. */
  floatingWorkspaceShortcutsActive: boolean
  floatingTerminalOpen: boolean
  floatingVisibleTabCount: number
  keybindings: AppStoreState['keybindings']
  openFloatingWorkspaceMaximized: () => void
  pluginCommands: ReturnType<typeof usePluginCommands>
  setFloatingTerminalOpen: (open: boolean) => void
  terminalShortcutPolicy: NonNullable<AppStoreState['settings']>['terminalShortcutPolicy']
  workspaceChromeActive: boolean
}

export function getKeybindingContext(target: EventTarget | null): KeybindingContext {
  return target instanceof HTMLElement && target.classList.contains('xterm-helper-textarea')
    ? 'terminal'
    : 'app'
}

export function createAppCommandHandlers(
  state: AppShortcutState,
  input?: ShortcutDispatchInput,
  keybindingContext: KeybindingContext = 'app',
  /** A plugin's `commands.run`: Orca's own action, never a plugin replacement (no loops). */
  builtInOnly = false,
  paletteMode?: 'preview' | 'run'
): Map<KeybindingActionId, () => boolean> {
  const {
    activeView,
    activeWorktreeId,
    actions,
    creationLayoutActive,
    floatingWorkspaceShortcutsActive,
    floatingTerminalOpen,
    keybindings,
    openFloatingWorkspaceMaximized,
    terminalShortcutPolicy,
    workspaceChromeActive
  } = state
  const floatingWorkspaceFocused = isFloatingWorkspacePanelFocused()
  const rightSidebarRevealable = rightSidebarVisibility.canRevealRightSidebar(state)
  const claim = (actionId: KeybindingActionId, run: () => void): boolean => {
    if (paletteMode === 'preview') {
      return true
    }
    input?.preventDefault()
    if (
      input &&
      keybindingContext === 'terminal' &&
      (terminalShortcutPolicy ?? 'orca-first') === 'orca-first'
    ) {
      showTerminalShortcutCaptureNotification({
        actionId,
        platform: shortcutPlatform,
        keybindings
      })
    }
    // A plugin command may replace the action; it falls back to `run`.
    if (builtInOnly) {
      run()
    } else {
      runBuiltInOrReplacement(actionId, run)
    }
    return true
  }
  const revealRightSidebarTab = (
    actionId: KeybindingActionId,
    tab: Parameters<AppShortcutActions['setRightSidebarTab']>[0]
  ): boolean =>
    rightSidebarRevealable
      ? claim(actionId, () => {
          actions.setRightSidebarTab(tab)
          actions.setRightSidebarOpen(true)
        })
      : false
  const modalOutsidePalette = () => {
    const { activeModal } = useAppStore.getState()
    return paletteMode && activeModal === 'worktree-palette' ? 'none' : activeModal
  }
  const historyHandler = (actionId: 'worktree.history.back' | 'worktree.history.forward') => () => {
    const activeModal = modalOutsidePalette()
    if (creationLayoutActive || !canNavigateWorktreeHistory({ activeView, activeModal })) {
      return false
    }
    const store = useAppStore.getState()
    const back = actionId === 'worktree.history.back'
    const canNavigate = back ? canGoBackWorktreeHistory : canGoForwardWorktreeHistory
    if (paletteMode && !canNavigate(store)) {
      return false
    }
    return claim(actionId, back ? store.goBackWorktree : store.goForwardWorktree)
  }

  return new Map<KeybindingActionId, () => boolean>([
    ['worktree.history.back', historyHandler('worktree.history.back')],
    ['worktree.history.forward', historyHandler('worktree.history.forward')],
    [
      'sidebar.left.toggle',
      () =>
        claim('sidebar.left.toggle', () => {
          if (!showWorkspaceListThen(useAppStore)) {
            actions.toggleSidebar()
          }
        })
    ],
    [
      'sidebar.sleepingWorkspaces.toggle',
      () =>
        claim('sidebar.sleepingWorkspaces.toggle', () => {
          const store = useAppStore.getState()
          const nextShowSleeping = !store.showSleepingWorkspaces
          setShowSleepingWorkspacesKeepingActiveRow(nextShowSleeping)
          if (nextShowSleeping) {
            store.setSidebarOpen(true)
          }
        })
    ],
    ...createSidebarAppCommandHandlers({
      claim,
      shortcutTarget: input?.target,
      creationLayoutActive,
      floatingWorkspaceFocused,
      modalOutsidePalette,
      ignorePalette: paletteMode !== undefined
    }),
    [
      'floatingWorkspace.maximize',
      () => {
        if (floatingTerminalOpen || !floatingWorkspaceShortcutsActive) {
          return false
        }
        return claim('floatingWorkspace.maximize', openFloatingWorkspaceMaximized)
      }
    ],
    [
      'tab.rename',
      () => {
        if (!workspaceChromeActive || floatingWorkspaceFocused) {
          return false
        }
        // Resolve both terminal and structured-chat rename targets; a terminal-only gate silently ignores chat.
        const tabId = resolveActiveTabRenameTarget(activeWorktreeId, useAppStore.getState())
        if (!tabId) {
          return false
        }
        return claim('tab.rename', () => requestTerminalTabRename(tabId))
      }
    ],
    [
      'workspace.rename',
      () => {
        if (!workspaceChromeActive || floatingWorkspaceFocused || !activeWorktreeId) {
          return false
        }
        return claim('workspace.rename', () => {
          // A bot's or group's page is its home, not a worktree: say so rather than rename
          // something else or queue a Projects reveal that can never land.
          const unsupported = workspaceRenameUnsupportedReason(readSidebarRevealTarget())
          if (unsupported) {
            toast.info(unsupported)
            return
          }
          useAppStore.getState().setSidebarOpen(true)
          requestScrollToCurrentWorkspaceRevealAndRename()
        })
      }
    ],
    [
      'workspace.openBoard',
      () => {
        // A new profile has no board, so its (user-bound) chord falls through like any unbound key.
        if (
          activeView === 'settings' ||
          !isWorkspaceBoardAvailable(useAppStore.getState().settings)
        ) {
          return false
        }
        return claim('workspace.openBoard', () => {
          const toggleBoard = (): void => {
            window.dispatchEvent(new CustomEvent(TOGGLE_WORKSPACE_BOARD_EVENT))
          }
          if (showWorkspaceListThen(useAppStore, toggleBoard)) {
            return
          }
          useAppStore.getState().setSidebarOpen(true)
          toggleBoard()
        })
      }
    ],
    [
      'view.tasks',
      () => {
        const store = useAppStore.getState()
        if (activeView === 'settings' || !store.repos.some((repo) => isGitRepoKind(repo))) {
          return false
        }
        return claim('view.tasks', () => store.openTaskPage())
      }
    ],
    [
      'view.plugins',
      createPluginsSettingsShortcutHandler(input?.target, () =>
        claim('view.plugins', openPluginsFromShortcut)
      )
    ],
    [
      'sidebar.right.toggle',
      () =>
        rightSidebarVisibility.canShowRightSidebarForView(activeView)
          ? claim('sidebar.right.toggle', () => actions.toggleRightSidebar())
          : false
    ],
    [
      'sidebar.explorer.toggle',
      () =>
        rightSidebarRevealable
          ? claim('sidebar.explorer.toggle', () => actions.showRightSidebarFiles())
          : false
    ],
    [
      'sidebar.search.toggle',
      () =>
        rightSidebarRevealable
          ? claim('sidebar.search.toggle', () => actions.showRightSidebarSearch())
          : false
    ],
    [
      'sidebar.sourceControl.toggle',
      () =>
        // Why: the terminal's own find bar owns this chord while it is open.
        document.querySelector('[data-terminal-search-root]')
          ? false
          : revealRightSidebarTab('sidebar.sourceControl.toggle', 'source-control')
    ],
    ['sidebar.checks.toggle', () => revealRightSidebarTab('sidebar.checks.toggle', 'checks')],
    ['sidebar.ports.toggle', () => revealRightSidebarTab('sidebar.ports.toggle', 'ports')]
  ])
}
