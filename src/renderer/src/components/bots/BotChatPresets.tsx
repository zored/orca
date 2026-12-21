import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useTranslate } from '@/i18n/use-translate'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { formatShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { BOT_PRESET_KEYS } from '../../../../shared/keybindings/definitions-robbo'
import { keybindingMatchesAction } from '../../../../shared/keybindings/matching'
import { textInputOwnsComposition } from '../../../../shared/keybindings/text-input-shortcut-policy'
import type { BotAgentSetup } from '../../../../shared/bots/bot-agent-setup'
import { chatSetupLabel, modelPreset } from './bot-chat-setup'
import { botErrorMessage } from './bot-presentation'

type Slot = (typeof BOT_PRESET_KEYS)[number]
const storageKey = (slot: Slot) => `orca.bot-chat-preset.v1.${slot}`

function readPreset(slot: Slot) {
  try {
    return modelPreset(JSON.parse(localStorage.getItem(storageKey(slot)) ?? 'null'))
  } catch (error) {
    console.warn('[bots] Cannot read model preset', error)
    return null
  }
}

export function useBotChatPresets(
  value: BotAgentSetup | undefined,
  disabled: boolean,
  choose: (setup: BotAgentSetup) => void
) {
  const t = useTranslate()
  const keybindings = useAppStoreKey('keybindings')
  const [presets, setPresets] = useState(
    () => new Map(BOT_PRESET_KEYS.map((slot) => [slot, readPreset(slot)]))
  )
  const candidate = modelPreset(value)
  function save(slot: Slot) {
    if (!candidate) {
      return
    }
    try {
      localStorage.setItem(storageKey(slot), JSON.stringify(candidate))
      setPresets(new Map(presets).set(slot, candidate))
    } catch (error) {
      toast.error(botErrorMessage(error))
    }
  }
  const onKeyDownCapture = (event: React.KeyboardEvent) => {
    if (textInputOwnsComposition(event.nativeEvent) || event.defaultPrevented) {
      return
    }
    const slot = BOT_PRESET_KEYS.find((key) =>
      keybindingMatchesAction(
        `bot.preset.${key}`,
        event.nativeEvent,
        getShortcutPlatform(),
        keybindings
      )
    )
    if (slot === undefined) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (!disabled && !event.repeat) {
      const preset = readPreset(slot)
      if (preset) {
        choose(preset)
      } else {
        toast.error(t('bots.replaceHome.emptyPreset', 'This preset slot is empty.'))
      }
    }
  }
  const controls = (
    <details className="text-sm">
      <summary className="cursor-pointer">{t('bots.replaceHome.presets', 'Model presets')}</summary>
      <p className="my-2 text-xs text-muted-foreground">
        {t(
          'bots.replaceHome.hint',
          'Choose a model, then save it in a slot. A shortcut selects a preset without starting a chat.'
        )}
      </p>
      <div className="scrollbar-sleek max-h-48 overflow-y-auto">
        {BOT_PRESET_KEYS.map((slot) => {
          const preset = presets.get(slot)
          const combo = formatShortcutKeyComboDetails(`bot.preset.${slot}`, keybindings)[0]
          return (
            <div key={slot} className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-w-0 flex-1 justify-start"
                disabled={disabled || !preset}
                onClick={() => preset && choose(preset)}
              >
                {combo ? <ShortcutKeyCombo {...combo} size="compact" /> : slot}
                <span className="truncate">
                  {preset ? chatSetupLabel(preset) : t('bots.replaceHome.empty', 'Empty')}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled || !candidate}
                onClick={() => save(slot)}
              >
                {t('bots.replaceHome.save', 'Save selection')}
              </Button>
            </div>
          )
        })}
      </div>
    </details>
  )
  return { controls, onKeyDownCapture }
}
