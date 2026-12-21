import type { AvatarImageAgent } from './avatar-generation/avatar-generation-contract'

export const BOT_HOME_ROTATE_IDLE_MINUTES = 5
export const BOT_HOME_SAVE_TIMEOUT_MS = 5 * 60_000
export const BOT_HOME_REPLACE_RPC_TIMEOUT_MS = BOT_HOME_SAVE_TIMEOUT_MS + 30_000

export function botHomeIdleMinutes(value: number | undefined): number {
  return value !== undefined && Number.isSafeInteger(value) && value > 0
    ? value
    : BOT_HOME_ROTATE_IDLE_MINUTES
}

/** Settings › Bots. */
export type BotsGlobalSettings = {
  /**
   * Bots (Settings › Bots), on unless turned off. Off hides every bot surface and skips bot runs; bot folders stay on disk.
   * The first-bot card's Skip turns this off too, so Enable bots is the one switch that brings them back.
   */
  botsEnabled?: boolean
  botHomeRotateIdleMinutes?: number
  /** Legacy preference kept optional for backwards compatibility with existing settings files. */
  skipNewHomeChatConfirm?: boolean
  /** Switching the agent in a bot's own Home Chat switches without asking, once Don't ask again was ticked. */
  skipBotAgentSwitchConfirm?: boolean
  /** Remove access (Share dialog and People panel) removes without asking, once the owner ticked Don't ask again. */
  skipRemoveAccessConfirm?: boolean
  /** A person's message to a busy bot in Orca: `steer` joins its running turn, `queue` waits for it to end. Absent means steer. */
  botFollowUps?: 'steer' | 'queue'
  /** The agent the avatar Generate tab used last; it opens on that agent while it can still run. */
  avatarGenerationAgent?: AvatarImageAgent
  /** The description that made a bot's saved picture, by `host|bot|avatar`; shown as its caption. */
  generatedAvatarDescriptions?: Record<string, string>
}
