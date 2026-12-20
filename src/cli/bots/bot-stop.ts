import { getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { callBots, findBot } from './bot'

type BotStopResult = {
  stopped: string[]
  incomplete: { id: string; reason: string }[]
}

export const BOT_STOP_HANDLERS: Record<string, CommandHandler> = {
  'bot stop': async ({ flags, client, json }) => {
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const result = await callBots<BotStopResult>(client, 'bots.stop', { botId: bot.id })
    printResult(result, json, ({ stopped, incomplete }) =>
      [
        `Stopped ${stopped.length} chats and workers for ${bot.name}. Their history is kept.`,
        ...incomplete.map(({ id, reason }) => `${id}: ${reason}`)
      ].join('\n')
    )
    if (result.result.incomplete.length) {
      throw new RuntimeClientError('bot_stop_incomplete', 'Some agents did not confirm their stop.')
    }
  }
}
