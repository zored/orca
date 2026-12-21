import { useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import {
  selectSidebarBotDigits,
  useRowKeyboardPreview
} from '@/components/sidebar/worktree-list/navigation/sidebar-keyboard-cycle-state'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { formatKeybinding } from '../../../../shared/keybindings/formatting'
import { useShortcutKeyDetails } from '@/lib/keyboard/useShortcutLabel'
import { composeWorktreeHostIdentity } from '../../../../shared/worktree/host-qualified-identity'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import {
  clearBotsKeyboardCycleEntries,
  publishBotsKeyboardCycleEntries,
  type BotsKeyboardCycleEntry
} from '@/components/sidebar/worktree-list/navigation/bots-keyboard-cycle-entries'
import type { Bot } from '../../../../shared/bot-types'
import { summarizeBotPreview } from '../../../../shared/bots/bot-collapsed-preview'
import { botsListIsCyclable, planBotsCycleRows } from './bots-keyboard-cycle-rows'
import { openBotFromSidebar } from './BotRow'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import type { useBotPreviewFacts } from './BotCollapsedPreview'

type CycleBotEntry = { id: string; bot: Bot; home: { id: string } }
/** A list entry: a bot's row, or a group's, which is not a stop. */
type CycleListEntry = ({ kind: 'bot' } & CycleBotEntry) | { kind: 'group'; id: string }
type SidebarFacts = ReturnType<typeof useBotPreviewFacts>

function useBotSidebarEntryFacts(
  entries: readonly { id: string }[],
  facts: SidebarFacts
): SidebarFacts {
  return useMemo(() => {
    const byEntry = new Map(facts.map((fact) => [botSidebarEntryKey(fact.bot), fact]))
    return entries.flatMap((entry) => byEntry.get(entry.id) ?? [])
  }, [facts, entries])
}

/**
 * Hands the Previous/Next workspace shortcut the Bots rows on screen, in order: one per bot, read
 * at key press so folds, search and reordering apply. Worker lines under a bot are not stops.
 */
export function useBotsKeyboardCyclePublication(
  args: {
    entries: readonly CycleListEntry[]
    listRef: React.RefObject<HTMLDivElement | null>
    /** The list is unfolded and has rows. */
    listShown: boolean
    onOpenBot: () => void
  },
  savedFacts: SidebarFacts,
  searchOpen: boolean
) {
  const facts = useBotSidebarEntryFacts(args.entries, savedFacts)
  const [owner] = useState(() => Symbol('bots-keyboard-cycle'))
  const latest = useRef({ ...args, facts })
  useEffect(() => {
    latest.current = { ...args, facts }
  })
  useEffect(() => {
    publishBotsKeyboardCycleEntries(owner, (includeHidden) =>
      readCycleEntries(latest.current, includeHidden)
    )
    return () => clearBotsKeyboardCycleEntries(owner)
  }, [owner])
  const botDigits = useAppStoreFields(
    ['sidebarBody', 'settings', 'orcaProfileAuthStatus', 'collapsedGroups'],
    selectSidebarBotDigits
  )
  const platform = getShortcutPlatform()
  const mac = platform === 'darwin'
  const workspaceKeys = useShortcutKeyDetails('workspace.selectByIndex').keys
  const modifiers = (mac ? formatKeybinding('Mod+1', platform) : workspaceKeys).slice(0, -1)
  const shortcuts = new Map<string, string[]>(
    (mac || botDigits) && !searchOpen && modifiers.length
      ? cycleRows(args.entries)
          .slice(0, mac ? 10 : 9)
          .map((row, index) => [row.owner.entryKey, [...modifiers, String((index + 1) % 10)]])
      : []
  )
  return { shortcuts, facts, preview: summarizeBotPreview(facts) }
}

function cycleRows(entries: readonly CycleListEntry[]) {
  const { getKnownWorktreeById } = useAppStore.getState()
  return planBotsCycleRows(
    entries
      .flatMap((entry) => (entry.kind === 'bot' ? [entry] : []))
      .map((entry) => ({
        entryKey: entry.id,
        homeId: entry.home.id,
        hostId: entry.bot.hostId,
        bot: entry.bot
      }))
  ).filter((row) => getKnownWorktreeById(row.worktreeId, row.executionHostId) !== undefined)
}

function readCycleEntries(
  args: Parameters<typeof useBotsKeyboardCyclePublication>[0] & {
    facts: SidebarFacts
  },
  includeHidden = false
): BotsKeyboardCycleEntry[] {
  const list = args.listRef.current
  if (
    !includeHidden &&
    !botsListIsCyclable({
      shown: args.listShown,
      mounted: list !== null,
      underSearchResults: list?.closest('[data-bot-sidebar-list-under-results]') != null
    })
  ) {
    return []
  }
  const needsYou = new Set(
    args.facts
      .filter((fact) => fact.sortSignal === 'attention')
      .map((fact) => botSidebarEntryKey(fact.bot))
  )
  return cycleRows(args.entries).map((row) => ({
    entryKey: row.owner.entryKey,
    worktreeId: row.worktreeId,
    executionHostId: row.executionHostId,
    bot: row.owner.bot,
    needsYou: needsYou.has(row.owner.entryKey),
    open: () => openBotFromSidebar(row.owner.bot, args.onOpenBot)
  }))
}

/**
 * Which bot row lights. A held key previews a row before it opens, as in Projects: the preview
 * stands for the open workspace, so only the previewed row is highlighted.
 */
export function useBotsActiveHome(
  activeWorkspaceId: string | null,
  entries: readonly CycleListEntry[]
): {
  keyboardPreview: ReturnType<typeof useRowKeyboardPreview>
  isActiveHome: (bot: Bot, homeId: string) => boolean
} {
  const homes = useMemo(() => {
    const keys = new Set<string>()
    for (const entry of entries) {
      if (entry.kind === 'bot') {
        keys.add(composeWorktreeHostIdentity(entry.bot.hostId, folderWorkspaceKey(entry.home.id)))
      }
    }
    return keys
  }, [entries])
  const keyboardPreview = useRowKeyboardPreview((preview) =>
    homes.has(composeWorktreeHostIdentity(preview.executionHostId, preview.worktreeId))
  )
  const activeHostId = useAppStoreKey(
    'activeWorkspaceExecutionHostId',
    (activeWorkspaceExecutionHostId) => activeWorkspaceExecutionHostId ?? null
  )
  const isActiveHome = (bot: Bot, homeId: string): boolean => {
    const key = folderWorkspaceKey(homeId)
    // The same home id on two computers is two rows, and only the open one's computer lights. An
    // activation that recorded no computer can't tell them apart, so it lights both, as before.
    return keyboardPreview
      ? keyboardPreview.worktreeId === key && keyboardPreview.executionHostId === bot.hostId
      : activeWorkspaceId === key && (activeHostId === null || activeHostId === bot.hostId)
  }
  return { keyboardPreview, isActiveHome }
}
