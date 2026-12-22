import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  KEPT_TRANSCRIPTS_PER_TAB,
  useNativeChatViewState
} from '../../pane/ownership/native-chat-view-memory'
import { useNativeChatFindOpen } from '../../viewport/find/native-chat-find-query'

export function useNativeChatCommandVisibility(transcriptKey: string) {
  const byDefault = useAppStoreKey(
    'settings',
    (settings) => settings?.nativeChatHideCommands === true
  )
  const [override, setOverride] = useNativeChatViewState<boolean | undefined>(
    `hide-commands:${transcriptKey}`,
    undefined,
    KEPT_TRANSCRIPTS_PER_TAB
  )
  const findOpen = useNativeChatFindOpen()
  const hidden = override ?? byDefault
  return {
    hidden: hidden && !findOpen,
    revealing: hidden && findOpen,
    control: findOpen ? null : (
      <NativeChatCommandVisibility hidden={hidden} toggle={() => setOverride(!hidden)} />
    )
  }
}

function NativeChatCommandVisibility({
  hidden,
  toggle
}: {
  hidden: boolean
  toggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = hidden
    ? t('components.native-chat.status.showCommands', 'Show commands in this chat')
    : t('components.native-chat.status.hideCommands', 'Hide commands in this chat')
  const Icon = hidden ? EyeOff : Eye
  return (
    <div className="-mt-3 flex text-chat-foreground-faint">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost-inset"
            size="icon-xs"
            className="-ml-1"
            aria-label={label}
            aria-expanded={!hidden}
            onClick={toggle}
          >
            <Icon aria-hidden="true" className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
