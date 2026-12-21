import type { Bot } from '../../shared/bot-types'
import { botHome, type BotHomeOf } from '../../shared/bots/bot-home-of'
import type { BotChatDependencies } from './bot-chat-session-contract'

const replacing = new Set<string>()
const saving = new Set<string>()

export async function runHomeReplacement(key: string, run: () => Promise<string>): Promise<string> {
  if (replacing.has(key)) {
    throw new Error('This Home Chat is already being replaced.')
  }
  replacing.add(key)
  try {
    return await run()
  } finally {
    replacing.delete(key)
  }
}

export function savingHome(bot: Bot, of: BotHomeOf): string | undefined {
  const home = botHome(bot, of)
  return home && saving.has(home) ? home : undefined
}

export async function saveBeforeClose(
  save: BotChatDependencies['saveHome'],
  bot: Bot,
  of: BotHomeOf,
  old: string,
  next: string
): Promise<number | undefined> {
  if (!save) {
    return undefined
  }
  const started = Date.now()
  saving.add(old)
  try {
    await save(bot, of, old, next)
    return started
  } finally {
    saving.delete(old)
  }
}
