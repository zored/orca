import { expect, it } from 'vitest'
import { BOT_PRESET_KEYS } from './definitions-robbo'
import { findKeybindingConflicts } from './formatting'
import { keybindingMatchesAction } from './matching'
import type { KeybindingActionId } from './types'

it('keeps the bot launch, card and preset shortcuts clear of other defaults', () => {
  const relevantActionIds: KeybindingActionId[] = [
    'bot.chat.new',
    'bot.home.replace',
    'bot.needsYou.first',
    'botItem.previous',
    'botItem.next',
    'botItem.previousStatus',
    'botItem.nextStatus',
    ...BOT_PRESET_KEYS.map((key): KeybindingActionId => `bot.preset.${key}`)
  ]
  for (const platform of ['darwin', 'linux', 'win32'] as const) {
    expect(
      findKeybindingConflicts(
        platform,
        {},
        { relevantActionIds, includeMainProcessInterception: true }
      )
    ).toEqual([])
  }
  expect(
    keybindingMatchesAction(
      'bot.home.replace',
      { key: 'h', code: 'KeyH', metaKey: true, altKey: true },
      'darwin'
    )
  ).toBe(false)
})
