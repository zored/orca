import { Hourglass } from 'lucide-react'
import {
  NativeChatHeldTextSessionContext,
  NativeChatReplyRevealsContext,
  NativeChatSaveFallbackContext,
  useNativeChatHeldReveals
} from '../../markdown/native-chat-reply-reveals'
import type { NativeChatTranscriptRowContext } from '../rows/NativeChatTranscriptRow'
import { useId, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { cn } from '@/lib/class-names'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { AgentSessionTurnRetryActivity } from '../../../../../../shared/agent-session/agent-session-wire'
import type { NativeChatLiveLine } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-live-line'
import { nativeChatReasoningDisclosureKey } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-reasoning-row'
import { NativeChatCompactionRow } from '../notices/NativeChatCompactionRow'
import { describeNativeChatRetryStatus } from '../../../../../../shared/native-chat/transcript/turns/native-chat-retry-status'
import {
  describeNativeChatActiveTurnLabel,
  type NativeChatActiveTurnLabel
} from '../../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'
import {
  NativeChatReasoningBody,
  NativeChatReasoningChevron
} from './NativeChatReasoningDisclosure'
import { useNativeChatDisclosure } from '../disclosure/native-chat-disclosure-store'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useRetryCountdownSeconds } from './use-retry-countdown-seconds'

// Literal keys with literal fallbacks: a dynamic key registers no catalog reference.
function statusLabel(
  key: Extract<NativeChatActiveTurnLabel, { source: 'status' }>['key'],
  t: Translate = translate
): string {
  switch (key) {
    case 'thinking':
      return t('components.native-chat.status.thinking', 'Thinking')
    case 'stopping':
      return t('components.native-chat.status.stopping', 'Stopping…')
    case 'working':
      return t('components.native-chat.status.working', 'Working…')
  }
}

function retryStatusLabel(
  retry: AgentSessionTurnRetryActivity,
  remainingSeconds: number,
  t: Translate = translate
): string {
  const described = describeNativeChatRetryStatus(retry, remainingSeconds)
  const params = {
    ...(described.duration !== undefined ? { duration: described.duration } : {}),
    ...(described.attempt !== undefined ? { attempt: described.attempt } : {}),
    ...(described.maxAttempts !== undefined ? { maxAttempts: described.maxAttempts } : {})
  }
  switch (described.key) {
    case 'rateLimitedRetryingInAttempts':
      return t(
        'components.native-chat.status.rateLimitedRetryingInAttempts',
        'Rate limited · retrying in {{duration}} ({{attempt}}/{{maxAttempts}})',
        params
      )
    case 'rateLimitedRetryingIn':
      return t(
        'components.native-chat.status.rateLimitedRetryingIn',
        'Rate limited · retrying in {{duration}}',
        params
      )
    case 'rateLimitedRetryingAttempts':
      return t(
        'components.native-chat.status.rateLimitedRetryingAttempts',
        'Rate limited · retrying ({{attempt}}/{{maxAttempts}})',
        params
      )
    case 'rateLimitedRetrying':
      return t('components.native-chat.status.rateLimitedRetrying', 'Rate limited · retrying')
    case 'serverBusyRetryingInAttempts':
      return t(
        'components.native-chat.status.serverBusyRetryingInAttempts',
        'Server busy · retrying in {{duration}} ({{attempt}}/{{maxAttempts}})',
        params
      )
    case 'serverBusyRetryingIn':
      return t(
        'components.native-chat.status.serverBusyRetryingIn',
        'Server busy · retrying in {{duration}}',
        params
      )
    case 'serverBusyRetryingAttempts':
      return t(
        'components.native-chat.status.serverBusyRetryingAttempts',
        'Server busy · retrying ({{attempt}}/{{maxAttempts}})',
        params
      )
    case 'serverBusyRetrying':
      return t('components.native-chat.status.serverBusyRetrying', 'Server busy · retrying')
  }
}

/** Keep the clock in the turn bar; this tail shows activity or discloses open reasoning. */
export function NativeChatTurnActivityLine({
  line,
  hideCommands = false,
  context
}: {
  line: NativeChatLiveLine
  hideCommands?: boolean
  /** The transcript's, so reasoning held while the window was hidden is drawn at once too. */
  context?: Pick<NativeChatTranscriptRowContext, 'heldTextSession' | 'savesAsRepliesGrow'>
}): React.JSX.Element {
  const t = useTranslate()
  const resolved = describeNativeChatActiveTurnLabel(line)
  const retryAt = resolved.source === 'retry' ? resolved.retry.retryAt : undefined
  const remainingSeconds = useRetryCountdownSeconds(retryAt)
  const retryTooltip = resolved.source === 'retry' ? resolved.retry.rawMessage : undefined
  const label =
    resolved.source === 'retry'
      ? retryStatusLabel(resolved.retry, remainingSeconds, t)
      : resolved.source === 'activity'
        ? resolved.text
        : resolved.source === 'waiting'
          ? resolved.delivering
            ? t('components.native-chat.status.sendingTo', 'Sending to {{agent}}…', {
                agent: resolved.agentName
              })
            : t('components.native-chat.status.waitingFor', 'Waiting for {{agent}}…', {
                agent: resolved.agentName
              })
          : resolved.source === 'compacting'
            ? t('components.native-chat.status.compacting', 'Compacting context…')
            : statusLabel(resolved.key, t)
  const { reasoning } = line
  // The finished row reads this key too, so a block opened here lands open once it ends.
  const disclosureKey = reasoning
    ? nativeChatReasoningDisclosureKey(reasoning.message.id)
    : undefined
  const disclosure = useNativeChatDisclosure(disclosureKey, false)
  const collapseActivity = useAppStoreKey(
    'settings',
    (settings) => settings?.nativeChatCollapseLiveActivity === true
  )
  const compact = collapseActivity && !line.stopping && !(hideCommands && line.retry)
  const [activityExpanded, setActivityExpanded] = useState(false)
  const open = compact ? activityExpanded : reasoning !== null && disclosure.open
  const hideLabel = compact && !open
  const toggle = (next: boolean) => {
    if (compact) {
      setActivityExpanded(next)
    }
    if (reasoning) {
      disclosure.setOpen(next)
    }
  }
  const toggleLabel = compact
    ? open
      ? t('components.native-chat.status.hideLiveActivity', 'Hide live activity')
      : t('components.native-chat.status.showLiveActivity', 'Show live activity')
    : undefined
  const labelId = useId()
  // The body unmounts when collapsed; this line outlives it, so its reveal resumes on reopening.
  const heldReveals = useNativeChatHeldReveals(disclosureKey)

  if (resolved.source === 'compacting') {
    return (
      <div aria-live="polite" aria-atomic="true" data-native-chat-turn-activity="true">
        <NativeChatCompactionRow state="running" label={label} />
      </div>
    )
  }
  if (hideCommands && !line.stopping && !line.retry) {
    return (
      <div
        className="flex min-h-6 items-center text-chat-foreground-faint"
        data-native-chat-turn-activity="true"
        role="status"
      >
        <Hourglass className="size-4" aria-hidden="true" />
        <span className="sr-only">{statusLabel('working', t)}</span>
      </div>
    )
  }
  const labelClassName =
    resolved.source === 'retry'
      ? 'min-w-0 truncate tabular-nums text-chat-foreground'
      : 'min-w-0 truncate text-chat-foreground'
  return (
    <Collapsible open={open} onOpenChange={toggle}>
      {/* Keep one live region so label changes announce; overlay its trigger and place reasoning outside it. */}
      <div
        className="group/reasoning relative flex min-h-6 items-center gap-1.5 text-sm leading-relaxed text-chat-foreground-faint"
        data-native-chat-turn-activity="true"
        data-state={open ? 'open' : 'closed'}
        aria-live="polite"
        aria-atomic="true"
      >
        {retryTooltip && !hideLabel ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LoadingSpinner className="size-4 shrink-0" />
                <span id={labelId} className={hideLabel ? 'sr-only' : labelClassName}>
                  {label}
                </span>
              </span>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} className="max-w-sm break-words">
              {retryTooltip}
            </TooltipContent>
          </Tooltip>
        ) : (
          <>
            <LoadingSpinner className="size-4 shrink-0" />
            <span id={labelId} className={hideLabel ? 'sr-only' : labelClassName}>
              {hideLabel ? statusLabel('working', t) : label}
            </span>
          </>
        )}
        {(reasoning || compact) && !hideLabel ? <NativeChatReasoningChevron /> : null}
        {reasoning || compact ? (
          <CollapsibleTrigger asChild>
            <button
              type="button"
              aria-label={toggleLabel}
              aria-labelledby={compact ? undefined : labelId}
              className={cn(
                'absolute inset-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                hideLabel && 'w-6 cursor-pointer'
              )}
            />
          </CollapsibleTrigger>
        ) : null}
      </div>
      {reasoning ? (
        <CollapsibleContent>
          <NativeChatReplyRevealsContext.Provider value={heldReveals}>
            <NativeChatHeldTextSessionContext.Provider value={context?.heldTextSession}>
              <NativeChatSaveFallbackContext.Provider value={context?.savesAsRepliesGrow ?? false}>
                <NativeChatReasoningBody
                  rowKey={disclosureKey}
                  markdown={reasoning.markdown}
                  streaming
                  savedRevision={reasoning.message.journalRevision}
                />
              </NativeChatSaveFallbackContext.Provider>
            </NativeChatHeldTextSessionContext.Provider>
          </NativeChatReplyRevealsContext.Provider>
        </CollapsibleContent>
      ) : null}
    </Collapsible>
  )
}
