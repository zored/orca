import { useCallback, useMemo } from 'react'
import { useNativeChatFindOpen } from '../../viewport/find/native-chat-find-query'
import {
  KEPT_TRANSCRIPTS_PER_TAB,
  useNativeChatViewState
} from '../../pane/ownership/native-chat-view-memory'
import { toggleNativeChatExpandedKey } from './native-chat-expanded-keys'

const NO_EXPANDED_TURNS: ReadonlySet<string> = new Set()

/** A transcript's expanded turns, kept with its chat tab so a released view returns with them open. */
export function useNativeChatExpandedTurns(
  transcriptKey: string,
  turnKeys: readonly (string | undefined)[]
): [ReadonlySet<string>, (turnKey: string) => void] {
  const [expanded, setExpanded] = useNativeChatViewState(
    `expanded-turns:${transcriptKey}`,
    NO_EXPANDED_TURNS,
    KEPT_TRANSCRIPTS_PER_TAB
  )
  const findOpen = useNativeChatFindOpen()
  const shown = useMemo(
    () => (findOpen ? new Set(turnKeys.filter((key) => key !== undefined)) : expanded),
    [expanded, findOpen, turnKeys]
  )
  const toggle = useCallback(
    (turnKey: string) => {
      if (!findOpen) {
        setExpanded((current) => toggleNativeChatExpandedKey(current, turnKey))
      }
    },
    [findOpen, setExpanded]
  )
  return [shown, toggle]
}
