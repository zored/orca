import React from 'react'
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut
} from '@/components/ui/dropdown-menu'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { useTranslate } from '@/i18n/use-translate'
import { botTarget } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import { AgentInstallOffers } from '../agent/AgentInstallOffers'
import type { AgentPickerMenuLaunch } from '../agent/AgentLaunchPickerMenuRow'
import { AgentPickerResultsScroller } from '../agent/AgentPickerResultsScroller'
import type { NewTabAgentMenuModel } from '../agent/launch-menu/new-tab-agent-menu-model'
import { isAgentMenuZeroReady } from '../../../../shared/agent-launch/picker/agent-launch-picker-listing'
import { chatUnavailableLabel } from '../agent/launch-menu/agent-menu-row-presentation'
import { AgentMenuLoadingRows } from '../agent/launch-menu/AgentMenuItems'
import { botAgentLabel } from './bot-presentation'
import { useBotNewChatLaunch } from './use-bot-new-chat-launch'
import type { BotHomeOffers } from '../../../../shared/bots/bot-agent-choices'
import { setBotChatLaunchPlace } from './bot-chat-launch-place'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'

/** The + menu's side-chat agent items in a bot's home, as far as `offers` has them. The menu's
 *  search field keeps focus on open; while it holds a query the same chats are search results
 *  instead (`buildBotNewChatSearchOptions`). */
export function BotNewChatMenuItems({
  bot,
  offers,
  workspaceId,
  model,
  runLaunch
}: {
  bot: Bot
  offers: BotHomeOffers
  workspaceId?: string
  model?: NewTabAgentMenuModel
  runLaunch?: AgentPickerMenuLaunch
}): React.JSX.Element {
  const t = useTranslate()
  const { startSideChat } = useBotNewChatLaunch(bot, workspaceId)
  const sideShortcut = useOptionalShortcutLabel('bot.chat.new')
  const defaultShortcut = useOptionalShortcutLabel('zoom.reset')
  const homeShortcut = useOptionalShortcutLabel('bot.home.replace')

  const entries = offers.agents
  const isTeammate = offers.workspaceTabs === 'teammate'
  const loading = !isTeammate && model?.state === 'loading'
  const hasReady = !(isTeammate ? false : isAgentMenuZeroReady(model)) && entries.length > 0
  if (loading) {
    return <AgentMenuLoadingRows count={model.placeholderCount} variant="create" />
  }
  if (!hasReady) {
    return (
      <AgentInstallOffers
        hostTarget={isTeammate ? null : botTarget(bot)}
        model={isTeammate ? undefined : model}
        runLaunch={isTeammate ? undefined : runLaunch}
        hideAgentSettings
        variant="create"
      />
    )
  }
  return (
    <>
      <DropdownMenuLabel variant="create">
        <span className="min-w-0 truncate font-medium">{bot.name}</span>
        <span className="shrink-0 whitespace-nowrap opacity-75">
          · {t('bots.sideChats', 'Side chats')}
        </span>
      </DropdownMenuLabel>
      <AgentPickerResultsScroller>
        <div>
          <DropdownMenuItem
            variant="create"
            onSelect={() => startSideChat()}
            onKeyDown={sendTypingToSearch}
          >
            {t('bots.sideChatUseDefaults', 'Use bot defaults')}
            {defaultShortcut ? (
              <DropdownMenuShortcut>{defaultShortcut}</DropdownMenuShortcut>
            ) : null}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="create"
            onSelect={() => setBotChatLaunchPlace({ bot, workspaceId, mode: 'side' })}
          >
            {t('bots.sideChatChooseSetup', 'Choose agent and model…')}
            {sideShortcut ? <DropdownMenuShortcut>{sideShortcut}</DropdownMenuShortcut> : null}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="create"
            onSelect={() => setBotChatLaunchPlace({ bot, workspaceId, mode: 'home' })}
          >
            {t('bots.replaceHome.title', 'Replace Home Chat')}
            {homeShortcut ? <DropdownMenuShortcut>{homeShortcut}</DropdownMenuShortcut> : null}
          </DropdownMenuItem>
          {entries.map(({ agent, unavailable }) => {
            const label = botAgentLabel(agent)
            const fullLabel = t('bots.newChatWithAgent', 'New chat with {{name}} · {{agent}}', {
              name: bot.name,
              agent: label
            })
            const icon = (
              <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden="true">
                <AgentIcon agent={agent} size={14} className="size-3.5 text-current" />
              </span>
            )
            return unavailable ? (
              <DropdownMenuItem
                key={agent}
                variant="create"
                disabled
                aria-label={`${fullLabel} · ${chatUnavailableLabel(unavailable)}`}
                title={fullLabel}
              >
                {icon}
                <span className="min-w-0 flex-1 truncate">{label}</span>
                <span className="shrink-0 whitespace-nowrap font-normal text-muted-foreground">
                  {chatUnavailableLabel(unavailable)}
                </span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                key={agent}
                variant="create"
                onSelect={() => startSideChat(agent)}
                onKeyDown={sendTypingToSearch}
                aria-label={fullLabel}
                title={fullLabel}
              >
                {icon}
                <span className="min-w-0 flex-1 truncate">{label}</span>
              </DropdownMenuItem>
            )
          })}
        </div>
      </AgentPickerResultsScroller>
    </>
  )
}

/** Typing still searches: the keystroke goes to the menu's search field, not the menu's typeahead. */
function sendTypingToSearch(event: React.KeyboardEvent<HTMLDivElement>): void {
  const search = event.currentTarget.closest('[role="menu"]')?.querySelector('input')
  if (
    search &&
    event.key.length === 1 &&
    event.key !== ' ' &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey
  ) {
    event.stopPropagation()
    search.focus()
  }
}
