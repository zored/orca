import type { Bot } from '../../shared/bot-types'
import { getPresentNonBlankStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { applyBotAgentSetupEdit, getBotAgentSetupEdit } from '../automations/automation-bot-create'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { callBots, findBot } from './bot'

export const BOT_SET_HANDLERS: Record<string, CommandHandler> = {
  'bot set': async ({ flags, client, json }) => {
    const selector = getRequiredStringFlag(flags, 'bot')
    if (flags.has('home-inherit')) {
      if (
        flags.get('home-inherit') !== true ||
        ['agent', 'model', 'effort'].some((flag) => flags.has(flag))
      ) {
        throw new RuntimeClientError(
          'invalid_argument',
          'Use --home-inherit alone, without a value or launch edits.'
        )
      }
      const bot = await findBot(client, selector)
      const result = await callBots<{
        home?: { sessionId: string; agent: string; options: Record<string, string> }
      }>(client, 'bots.update', { botId: bot.id, updates: { homeInherit: true } })
      if (!result.result.home) {
        throw new RuntimeClientError(
          'invalid_argument',
          'This host does not support --home-inherit.'
        )
      }
      const { sessionId, agent, options } = result.result.home
      printResult(
        result,
        json,
        () =>
          `Home ${sessionId} follows ${bot.name} from the next turn: ${agent}, ${options.model ?? 'default model'}, effort ${options.effort ?? 'default'}, fast ${options.fastMode === 'true' ? 'on' : 'off'}.`
      )
      return
    }
    const model = getPresentNonBlankStringFlag(flags, 'model')
    const effort = getPresentNonBlankStringFlag(flags, 'effort')
    const edit = getBotAgentSetupEdit(flags)
    if (edit?.kind !== 'set') {
      throw new RuntimeClientError('invalid_argument', 'Pass --agent, --model or --effort.')
    }

    const bot = await findBot(client, selector)
    const setup = applyBotAgentSetupEdit(bot, { ...edit, model, effort })
    const launch = setup?.launch
    if (
      (model !== undefined && launch?.model !== model) ||
      (effort !== undefined && launch?.options?.effort !== effort)
    ) {
      throw new RuntimeClientError('invalid_argument', 'Invalid launch choice')
    }

    const result = await callBots<{ bot: Bot }>(client, 'bots.update', {
      botId: bot.id,
      updates: { ...(edit.agent ? { agent: edit.agent } : {}), launch: launch ?? null }
    })
    printResult(result, json, ({ bot: updated }) => {
      const model = updated.launch?.model ?? 'the default model'
      const effort = updated.launch?.options?.effort
      const effortNote = effort ? ` (effort ${effort})` : ''
      return `Updated ${updated.name} to use ${updated.agent} with ${model}${effortNote}. Chats using its defaults pick up the change on their next turn.`
    })
  }
}
