import { navigateFromRail } from '@/components/app-rail/app-rail-navigation'
import {
  lastSidebarBotKeys,
  readBotDigitRows
} from '@/components/sidebar/worktree-list/navigation/bots-keyboard-cycle-entries'
import {
  readBots,
  readBotHostIds,
  readBotItemsNeedingOwner,
  readBotWaits
} from '@/lib/bot-catalog-snapshot'
import { selectBotsEnabled } from '@/lib/bots-enabled'
import { isModalBackdropShown } from '@/lib/overlay-interaction/visible-overlay'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { withKeptBotHomes } from '@/lib/bot-host-kept-homes'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { getSidebarWorkspaceMarkerWindowKey } from '@/lib/workspace/ownership/window-ownership-index'
import { canHidePoppedOut } from '@/lib/workspace/ownership/window-ownership-client'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { getBotHomes } from '../../../../shared/bots/bot-homes'
import { arrangeBotSidebarEntries } from '../../../../shared/bots/bot-sidebar-view'
import { botSidebarHostShown } from '../../../../shared/bots/bot-sidebar-host-filter'
import {
  isSharedBotHost,
  sharedBotHostOf
} from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import { openBotFromSidebar } from './BotRow'

function unmountedBot(index: number) {
  const state = useAppStore.getState()
  const { botSidebarView: view, botsVisibleHostIds } = state
  const bots = readBots().filter(
    (bot) =>
      botSidebarHostShown(bot.hostId, botsVisibleHostIds, isSharedBotHost) &&
      !(view.hidePausedBots && bot.paused) &&
      !(view.hideSharedBots && isSharedBotHost(bot.hostId))
  )
  const keys = lastSidebarBotKeys()
  if (keys?.length) {
    const current = new Map(bots.map((bot) => [botSidebarEntryKey(bot), bot]))
    return keys.flatMap((key) => current.get(key) ?? [])[index]
  }
  const homes = withKeptBotHomes(selectFolderWorkspaces(state), readBotHostIds(), bots)
  const rows = getBotHomes(bots, homes, (bot) => sharedBotHostOf(bot.hostId)?.placedAt)
    .map(({ bot, home }) => ({
      kind: 'bot' as const,
      bot,
      home,
      poppedOut:
        getSidebarWorkspaceMarkerWindowKey(folderWorkspaceKey(home.id), bot.hostId) !== null
    }))
    .filter((row) => !view.hidePoppedOutBots || !canHidePoppedOut() || !row.poppedOut)
  return arrangeBotSidebarEntries(rows, view, ({ bot, home, poppedOut }) => {
    const waiting = (readBotItemsNeedingOwner(bot) ?? 0) > 0 || readBotWaits(bot).length > 0
    return {
      signal: waiting ? 'attention' : home.isUnread ? 'unread' : null,
      asleep:
        !waiting &&
        !home.isUnread &&
        !poppedOut &&
        state.activeWorktreeId !== folderWorkspaceKey(home.id),
      activityAt: home.lastActivityAt
    }
  })[index]?.bot
}

export function jumpToBotIndexFromShortcut(index: number): void {
  const store = useAppStore.getState()
  if (
    !selectBotsEnabled(store) ||
    (store.activeModal !== 'worktree-palette' && isModalBackdropShown())
  ) {
    return
  }
  const rows = readBotDigitRows()
  const row = rows?.[index]
  const bot = rows ? undefined : unmountedBot(index)
  if (!row && !bot) {
    return
  }
  navigateFromRail(() => {
    if (store.activeModal === 'worktree-palette') {
      appStoreActions.closeModal()
    }
    if (row) {
      row.open()
    } else if (bot) {
      openBotFromSidebar(bot, () => {})
    }
  })
}
