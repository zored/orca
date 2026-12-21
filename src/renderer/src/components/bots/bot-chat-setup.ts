import { BotAgentSetupSchema, type BotAgentSetup } from '../../../../shared/bots/bot-agent-setup'
import { botLaunchFromChoices } from '../../../../shared/bots/bot-launch'

export function chatSetup({ agent, launch }: BotAgentSetup): BotAgentSetup {
  return { agent, launch: launch && botLaunchFromChoices(launch) }
}

export function modelPreset(value: unknown): BotAgentSetup | null {
  const parsed = BotAgentSetupSchema.safeParse(value)
  if (!parsed.success || !parsed.data.launch?.model) {
    return null
  }
  const { agent, launch } = parsed.data
  const effort = launch.options?.effort
  return { agent, launch: { model: launch.model, ...(effort ? { options: { effort } } : {}) } }
}

export function chatSetupLabel({ agent, launch }: BotAgentSetup): string {
  return [agent, launch?.model, launch?.options?.effort].filter(Boolean).join(' · ')
}
