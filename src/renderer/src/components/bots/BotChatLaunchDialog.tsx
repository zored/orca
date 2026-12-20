import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { watchChatOpenIntent } from '@/lib/agent-session/open/chat-open-intent'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { BotAgentLaunchPicker, type BotAgentSetup } from './BotAgentLaunchPicker'
import { useBotAgentMenu } from './use-bot-agent-choices'
import { setBotChatLaunchPlace, useBotChatLaunchPlace } from './bot-chat-launch-place'
import {
  resetWorkspaceAgentHome,
  resolveWorkspaceAction,
  startWorkspaceAgentSession
} from './workspace-agent-target'
import { botErrorMessage } from './bot-presentation'
import { openBotChatTab } from './bot-session-open'

export default function BotChatLaunchDialog(): React.JSX.Element | null {
  const place = useBotChatLaunchPlace((state) => state.place)
  return place ? (
    <LaunchForm
      key={JSON.stringify([place.mode, place.bot.hostId, place.bot.id, place.workspaceId])}
      place={place}
    />
  ) : null
}

function LaunchForm({
  place
}: {
  place: NonNullable<ReturnType<typeof useBotChatLaunchPlace.getState>['place']>
}) {
  const t = useTranslate()
  const { bot, mode, workspaceId } = place
  const home = mode === 'home'
  const resolved = resolveWorkspaceAction(bot, workspaceId)
  const menu = useBotAgentMenu(resolved.catalogHostId, true, bot.agent, true)
  const [choice, setChoice] = useState<BotAgentSetup | 'current' | undefined>(
    home && resolved.homeSessionId ? 'current' : undefined
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const starting = choice && choice !== 'current' ? choice : bot
  const close = (): void => setBotChatLaunchPlace(null)
  const submit = async (): Promise<void> => {
    setPending(true)
    setError(null)
    try {
      await launchChat(place, resolved, choice)
    } catch (failure: unknown) {
      const message = botErrorMessage(failure)
      if (useBotChatLaunchPlace.getState().place === place) {
        setError(message)
        setPending(false)
      } else {
        toast.error(message)
      }
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) {
          close()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {home
              ? t('bots.replaceHome.title', 'Replace Home Chat')
              : t('bots.newSideChat.title', 'New bot chat')}
          </DialogTitle>
          {home ? (
            <DialogDescription>
              {t('bots.replaceHome.description', 'The previous Home Chat stays in history.')}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <BotAgentLaunchPicker
            model={menu.model}
            choices={menu.choices}
            value={starting}
            worktreeId={folderWorkspaceKey(bot.folderWorkspaceId)}
            withPermission={false}
            showChatDefaultHint={false}
            disabled={pending}
            inherit={{
              label: t('bots.sideChatUseDefaults', 'Use bot defaults'),
              agent: bot.agent,
              chosen: choice === undefined,
              onChoose: () => setChoice(undefined)
            }}
            onChange={setChoice}
          />
          {home && resolved.homeSessionId ? (
            <Button
              type="button"
              variant={choice === 'current' ? 'secondary' : 'ghost'}
              disabled={pending}
              onClick={() => setChoice('current')}
            >
              {t('bots.replaceHome.useCurrent', 'Use current Home settings')}
            </Button>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={close}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={pending || !resolved.target}>
              {home
                ? t('bots.replaceHome.action', 'Replace Home')
                : t('bots.newSideChat.action', 'Start chat')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

async function launchChat(
  place: NonNullable<ReturnType<typeof useBotChatLaunchPlace.getState>['place']>,
  resolved: ReturnType<typeof resolveWorkspaceAction>,
  choice: BotAgentSetup | 'current' | undefined
): Promise<void> {
  const intent = watchChatOpenIntent()
  try {
    const sessionId =
      place.mode === 'home'
        ? await resetWorkspaceAgentHome(resolved, choice)
        : await startWorkspaceAgentSession(
            place.bot,
            choice && choice !== 'current' ? { agent: choice.agent, launch: choice.launch } : {},
            place.workspaceId
          )
    if (useBotChatLaunchPlace.getState().place === place) {
      setBotChatLaunchPlace(null)
    }
    if (intent.moved()) {
      return
    }
    await (resolved.isOwnWorkspace
      ? openBotChatTab(resolved.agent, sessionId, intent)
      : activateAiVaultStructuredSession(
          { structuredSession: { workspaceId: resolved.workspaceId, sessionId } },
          undefined,
          resolved.activationTarget
        ))
  } finally {
    intent.stop()
  }
}
