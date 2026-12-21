import { useEffect, useMemo, useRef, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { AgentSessionOptionsResult } from '../../../../shared/agent-session/options/protocol/agent-session-options-result'
import { botHomeAgent } from '../../../../shared/bots/bot-home-of'
import { isBotAgent } from '../../../../shared/bot-types'
import { isAgentChatPermissionChoice } from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode'
import { agentPermissionChoiceLabel } from '../agent/launch-settings/agent-permission-choice-label'
import { chatSetup, chatSetupLabel } from './bot-chat-setup'
import { useBotChatPresets } from './BotChatPresets'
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
import { watchChatOpenPickFence } from '@/lib/agent-session/open/chat-open-still-wanted'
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
import { botAgentLabel, botErrorMessage } from './bot-presentation'
import { openBotChatTab } from './bot-session-open'

const replacing = new Set<string>()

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
  const resolved = useMemo(() => resolveWorkspaceAction(bot, workspaceId), [bot, workspaceId])
  const [current, setCurrent] = useState<{
    setup: BotAgentSetup
    permissionMode?: string
  }>()
  const [readError, setReadError] = useState<string>()
  useEffect(() => {
    const { target, homeSessionId: sessionId } = resolved
    if (!home || !sessionId || !target) {
      return
    }
    let stale = false
    void callRuntimeRpc<AgentSessionOptionsResult>(target, 'agentSession.options', { sessionId })
      .then(({ provider, current: { model, effort, permissionMode } }) => {
        const agent = provider ?? botHomeAgent(resolved.agent, resolved.person)
        if (!agent || !isBotAgent(agent)) {
          throw new Error(
            t('bots.replaceHome.unknownAgent', 'Could not read the current Home agent.')
          )
        }
        if (!stale) {
          setReadError(undefined)
          setCurrent({
            setup: chatSetup({
              agent,
              launch: { model, options: effort ? { effort } : undefined }
            }),
            permissionMode
          })
        }
      })
      .catch((failure: unknown) => {
        if (!stale) {
          setReadError(botErrorMessage(failure))
        }
      })
    return () => {
      stale = true
    }
  }, [home, resolved, t])
  const [choice, setChoice] = useState<BotAgentSetup | 'current' | undefined>(
    home && resolved.homeSessionId ? 'current' : undefined
  )
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const defaults = chatSetup(bot)
  const starting = choice === 'current' ? current?.setup : (choice ?? defaults)
  const currentDetail = current
    ? [
        chatSetupLabel(current.setup),
        isAgentChatPermissionChoice(current.permissionMode)
          ? agentPermissionChoiceLabel(
              current.permissionMode,
              botAgentLabel(current.setup.agent),
              t
            )
          : null
      ]
        .filter(Boolean)
        .join(' · ')
    : (readError ?? t('bots.replaceHome.reading', 'Reading Home settings…'))
  const menu = useBotAgentMenu(resolved.catalogHostId, true, starting?.agent ?? bot.agent, true)
  const [presetVersion, setPresetVersion] = useState(0)
  const presets = useBotChatPresets(starting, pending, (preset) => {
    if (!menu.choices.includes(preset.agent)) {
      setError(t('bots.replaceHome.unavailable', 'This preset is unavailable on this host.'))
      return
    }
    setError(null)
    setChoice(preset)
    setPresetVersion((version) => version + 1)
  })
  const close = (): void => setBotChatLaunchPlace(null)
  const submit = async (): Promise<void> => {
    if (submitting.current || !starting || !resolved.target) {
      return
    }
    submitting.current = true
    if (home) {
      close()
      await replaceHomeInBackground(t, place, resolved, choice)
      return
    }
    setPending(true)
    setError(null)
    try {
      await launchChat(place, resolved, choice)
    } catch (failure: unknown) {
      const message = botErrorMessage(failure)
      if (useBotChatLaunchPlace.getState().place === place) {
        setError(message)
        submitting.current = false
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
      <DialogContent onKeyDownCapture={presets.onKeyDownCapture}>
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
            if (!home) {
              void submit()
            }
          }}
        >
          {home && resolved.homeSessionId ? (
            <div className="grid gap-1">
              <Button
                type="button"
                variant={choice === 'current' ? 'secondary' : 'ghost'}
                className="h-auto justify-start whitespace-normal text-left"
                disabled={pending || !current}
                aria-pressed={choice === 'current'}
                onClick={() => setChoice('current')}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>{t('bots.replaceHome.useCurrent', 'Use current Home settings')}</span>
                  <span className="text-xs text-muted-foreground" aria-live="polite">
                    {currentDetail}
                  </span>
                </span>
              </Button>
              <Button
                type="button"
                variant={choice === undefined ? 'secondary' : 'ghost'}
                className="h-auto justify-start whitespace-normal text-left"
                disabled={pending}
                aria-pressed={choice === undefined}
                onClick={() => setChoice(undefined)}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>{t('bots.sideChatUseDefaults', 'Use bot defaults')}</span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      chatSetupLabel(defaults),
                      bot.permissionMode
                        ? agentPermissionChoiceLabel(
                            bot.permissionMode,
                            botAgentLabel(bot.agent),
                            t
                          )
                        : null
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </Button>
            </div>
          ) : null}
          {starting ? (
            <BotAgentLaunchPicker
              key={presetVersion}
              initiallyOpen={presetVersion === 0}
              model={menu.model}
              choices={menu.choices}
              value={starting}
              worktreeId={folderWorkspaceKey(bot.folderWorkspaceId)}
              withPermission={false}
              showChatDefaultHint={false}
              disabled={pending}
              inherit={
                home && resolved.homeSessionId
                  ? undefined
                  : {
                      label: t('bots.sideChatUseDefaults', 'Use bot defaults'),
                      detail: chatSetupLabel(defaults),
                      agent: bot.agent,
                      chosen: choice === undefined,
                      onChoose: () => setChoice(undefined)
                    }
              }
              onChange={(setup) => setChoice(chatSetup(setup))}
            />
          ) : null}
          {presets.controls}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={close}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              type={home ? 'button' : 'submit'}
              onClick={home ? () => void submit() : undefined}
              disabled={pending || !resolved.target || !starting}
            >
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

async function replaceHomeInBackground(
  t: ReturnType<typeof useTranslate>,
  ...[place, resolved, choice]: Parameters<typeof launchChat>
): Promise<void> {
  const key = JSON.stringify([resolved.catalogHostId, resolved.workspaceId, resolved.agent.id])
  if (replacing.has(key)) {
    return
  }
  replacing.add(key)
  const progress = toast.loading(
    t('bots.replaceHome.pending', 'Replacing Home Chat for {{bot}}…', { bot: place.bot.name })
  )
  try {
    await launchChat(place, resolved, choice)
    toast.success(
      t('bots.replaceHome.done', 'Replaced Home Chat for {{bot}}', { bot: place.bot.name }),
      { id: progress }
    )
  } catch (failure: unknown) {
    toast.error(botErrorMessage(failure), { id: progress })
  } finally {
    replacing.delete(key)
  }
}

async function launchChat(
  place: NonNullable<ReturnType<typeof useBotChatLaunchPlace.getState>['place']>,
  resolved: ReturnType<typeof resolveWorkspaceAction>,
  choice: BotAgentSetup | 'current' | undefined
): Promise<void> {
  const intent = watchChatOpenIntent()
  const pick =
    place.mode === 'home' ? watchChatOpenPickFence({ worktreeId: resolved.workspaceId }) : undefined
  try {
    const sessionId =
      place.mode === 'home'
        ? await resetWorkspaceAgentHome(
            resolved,
            choice && choice !== 'current' ? chatSetup(choice) : choice
          )
        : await startWorkspaceAgentSession(
            place.bot,
            choice && choice !== 'current' ? { agent: choice.agent, launch: choice.launch } : {},
            place.workspaceId
          )
    if (useBotChatLaunchPlace.getState().place === place) {
      setBotChatLaunchPlace(null)
    }
    pick?.setSessionId(sessionId)
    if (intent.moved() || pick?.stillWanted() === false || useBotChatLaunchPlace.getState().place) {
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
    pick?.stop()
    intent.stop()
  }
}
