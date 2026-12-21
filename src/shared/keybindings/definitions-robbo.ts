import type { KeybindingDefinition } from './types'
import { platformBindings } from './definitions-support'

export const BOT_PRESET_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const

export const ROBBO_KEYBINDING_DEFINITIONS: readonly KeybindingDefinition[] = [
  ...BOT_PRESET_KEYS.map((key): KeybindingDefinition => ({
    id: `bot.preset.${key}`,
    title: `Bot model preset ${key}`,
    group: 'Bots',
    scope: 'global',
    searchKeywords: ['bot', 'model', 'preset', 'effort'],
    defaultBindings: platformBindings([`Mod+Alt+Shift+${key}`])
  })),
  {
    id: 'worktree.commands',
    title: 'Show Command Palette',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['shortcut', 'command', 'action', 'palette'],
    defaultBindings: platformBindings(['Mod+Shift+P']),
    implicitDefaultYields: true
  },
  {
    id: 'sidebar.revealCurrent',
    title: 'Reveal Current in Sidebar',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['shortcut', 'sidebar', 'reveal', 'current'],
    defaultBindings: platformBindings([])
  },
  {
    id: 'sidebar.activity.toggle',
    title: 'Toggle Activity in Sidebar',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['shortcut', 'sidebar', 'activity', 'agents'],
    defaultBindings: platformBindings([])
  },
  {
    id: 'view.agentTree',
    title: 'Toggle Agent Tree',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['shortcut', 'activity', 'agents', 'tree'],
    defaultBindings: platformBindings(['Alt+Shift+A']),
    allowInTerminal: true,
    runsInChatPrompt: true
  },
  {
    id: 'sidebar.botNeedsYou.next',
    title: 'Next bot that needs you',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['shortcut', 'bot', 'needs you', 'attention'],
    defaultBindings: platformBindings(['Mod+Alt+N']),
    allowInTerminal: true,
    runsInChatPrompt: true
  },
  {
    id: 'bot.chat.new',
    title: 'New bot chat',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['bot', 'chat', 'agent', 'model'],
    defaultBindings: platformBindings(['Mod+Alt+Shift+B']),
    allowInTerminal: true,
    runsInChatPrompt: true
  },
  {
    id: 'bot.home.replace',
    title: 'Replace bot Home Chat',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['bot', 'chat', 'home', 'reset'],
    defaultBindings: platformBindings(['Mod+Alt+Shift+H']),
    allowInTerminal: true,
    runsInChatPrompt: true
  },
  {
    id: 'bot.needsYou.first',
    title: 'First Needs you item in this chat',
    group: 'Bots',
    scope: 'global',
    searchKeywords: ['bot', 'chat', 'item', 'attention'],
    defaultBindings: platformBindings(['Mod+Alt+Y']),
    allowInTerminal: true,
    runsInChatPrompt: true
  },
  ...(['previous', 'next'] as const).map((direction): KeybindingDefinition => ({
    id: `botItem.${direction}Status`,
    title: direction === 'next' ? 'Next item status' : 'Previous item status',
    group: 'Bots',
    scope: 'botItem',
    conflictGroups: ['global', 'tabs', 'botItem'],
    runsInChatPrompt: true,
    searchKeywords: ['bot', 'item', 'status', direction],
    defaultBindings: platformBindings([
      direction === 'next' ? 'Mod+Alt+Shift+ArrowDown' : 'Mod+Alt+Shift+ArrowUp'
    ])
  })),
  {
    id: 'sidebar.inbox.focus',
    title: 'Focus Inbox',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['shortcut', 'sidebar', 'activity', 'inbox', 'focus'],
    defaultBindings: { darwin: ['Mod+Shift+U'], linux: ['Mod+Shift+F8'], win32: ['Mod+Shift+F8'] },
    allowInTerminal: true,
    runsInChatPrompt: true
  }
]
