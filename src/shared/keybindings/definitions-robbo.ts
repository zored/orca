import type { KeybindingDefinition } from './types'
import { platformBindings } from './definitions-support'

export const ROBBO_KEYBINDING_DEFINITIONS: readonly KeybindingDefinition[] = [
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
    defaultBindings: platformBindings(['Mod+Alt+Shift+N']),
    allowInTerminal: true,
    runsInChatPrompt: true
  },
  {
    id: 'bot.home.replace',
    title: 'Replace bot Home Chat',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['bot', 'chat', 'home', 'reset'],
    defaultBindings: platformBindings(['Mod+Alt+H']),
    allowInTerminal: true,
    runsInChatPrompt: true
  },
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
