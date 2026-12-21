import { expect, it } from 'vitest'
import { BotChatReset } from '../../../../shared/rpc-contract/bots-params'
import { chatSetup, modelPreset } from './bot-chat-setup'

it('keeps permission out of the strict reset setup without losing the model or effort', () => {
  const selection = {
    agent: 'codex' as const,
    permissionMode: 'ask',
    launch: { model: 'gpt-5', options: { effort: 'high' } }
  }
  expect(BotChatReset.safeParse({ setup: selection }).success).toBe(false)
  const setup = chatSetup(selection)
  expect(BotChatReset.parse({ setup }).setup).toEqual({
    agent: 'codex',
    launch: { model: 'gpt-5', options: { effort: 'high' } }
  })
  expect(modelPreset(selection)).toBeNull()
  expect(
    modelPreset({
      ...setup,
      launch: { model: 'gpt-5', options: { effort: 'high', fastMode: 'true' } }
    })
  ).toEqual(setup)
})
