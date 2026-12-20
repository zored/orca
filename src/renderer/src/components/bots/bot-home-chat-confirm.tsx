import { useCallback } from 'react'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { translate } from '@/i18n/i18n'
import type { Bot, BotAgent } from '../../../../shared/bot-types'
import { botAgentLabel } from './bot-presentation'

export function useConfirmBotAgentSwitch(): (
  bot: Pick<Bot, 'name' | 'agent'>,
  next: BotAgent
) => Promise<boolean> {
  const confirm = useConfirmationDialog()
  return useCallback(
    (bot, next) => {
      const agent = botAgentLabel(next)
      return confirm({
        title: translate('bots.agentSwitch.title', 'Switch {{name}} to {{agent}}?', {
          name: bot.name,
          agent
        }),
        description: translate(
          'bots.agentSwitch.defaultsDescription',
          'Chats using {{name}}’s defaults continue on {{agent}} on their next turn. Chat-specific choices stay in effect.',
          { name: bot.name, agent }
        ),
        confirmLabel: translate('bots.agentSwitch.action', 'Switch to {{agent}}', { agent }),
        // A tab in the bot's agent picker switches agents with the picker still open.
        aboveMenus: true
      })
    },
    [confirm]
  )
}
