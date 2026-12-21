import { expect, it } from 'vitest'
import { botHomeSavePrompt } from './bot-home-save'

it('refreshes owner memory, forgets superseded facts before updating them, and journals the handoff last', () => {
  const prompt = botHomeSavePrompt('next-home-1234', 'owner')
  const steps = [
    'Add any unsaved owner decisions and preferences as dated lines.',
    'Replace entries the conversation made outdated and remove entries that turned wrong.',
    'bot memory forget --fact',
    'then add the corrected dated line to MEMORY.md.',
    'After refreshing memory, append exactly one dated Markdown list line to memory/journal/home-next-home-1234.md.',
    'Include the open topics, any outstanding decisions, where the discussion stopped',
    'Reply with HOME_HANDOFF_SAVED only after the writes and any forget commands succeed.'
  ]
  let previous = -1
  for (const step of steps) {
    const position = prompt.indexOf(step)
    expect(position, step).toBeGreaterThan(previous)
    previous = position
  }
})
