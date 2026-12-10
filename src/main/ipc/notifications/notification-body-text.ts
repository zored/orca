import { activityTurnTldr } from '../../../shared/agent-status/contracts/activity-turn-tldr'
import type { NotificationDispatchRequest } from '../../../shared/notifications/notification-settings-types'
import {
  hasSlackMentionMarkup,
  slackMentionsPlainText
} from '../../../shared/connectors/slack-message-markup'
import { sliceAtCodeUnitLimit } from '../../../shared/text/surrogate-safe-text-slice'

export const NOTIFICATION_BODY_PREVIEW_MAX_LENGTH = 180

export function buildMobileNotificationBody(
  args: NotificationDispatchRequest,
  fallback: string,
  repliesInSlack?: () => boolean
): string {
  if (
    args.source !== 'agent-task-complete' ||
    args.agentState !== 'done' ||
    (args.agentTurnOutcome !== undefined && args.agentTurnOutcome !== 'success') ||
    typeof args.agentTurnTldr !== 'string'
  ) {
    return fallback
  }
  const tldr = activityTurnTldr(args.agentTurnTldr)?.slice('**TLDR:**'.length).trim()
  if (
    !tldr
      ?.slice(1)
      .replace(/^\uFE0F/u, '')
      .trim()
  ) {
    return fallback
  }
  const slack = args.agentRepliesInSlack || (hasSlackMentionMarkup(tldr) && repliesInSlack?.())
  return normalizeNotificationText(
    slack ? slackMentionsPlainText(tldr) : tldr,
    NOTIFICATION_BODY_PREVIEW_MAX_LENGTH
  )
}

export function normalizeNotificationText(
  value: string | null | undefined,
  maxLength: number
): string {
  const normalized = value?.replace(/\s+/g, ' ').trim() ?? ''
  return normalized.length <= maxLength
    ? normalized
    : `${sliceAtCodeUnitLimit(normalized, maxLength - 1)}…`
}
