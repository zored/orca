import type { KeyboardEvent } from 'react'
import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import { INPUT_PROXY_SELECTOR, isEditableTarget } from '@/lib/text-input/focus/editable-target'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'

const LAYOUT_KEYS: Record<string, string> = { ц: 'w', е: 't', ч: 'x', ф: 'a', г: 'u', '.': '/' }

export function inboxKeyCommand(
  event: KeyboardEvent,
  search: HTMLInputElement | null
): string | null {
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    isImeOwnedKeyboardEvent(event.nativeEvent) ||
    hasVisibleOverlay()
  ) {
    return null
  }
  if (event.target === search && event.key === 'Escape') {
    return 'escape'
  }
  const target = event.target
  if (
    !(target instanceof HTMLElement) ||
    isEditableTarget(target) ||
    target.closest(`${INPUT_PROXY_SELECTOR}, .monaco-editor`)
  ) {
    return null
  }
  const literal = event.key.toLowerCase()
  const key = LAYOUT_KEYS[literal] ?? literal
  if (event.shiftKey) {
    return key === 'a' ? 'archive' : null
  }
  if ((key === 'enter' || key === ' ') && target.closest('button:not([data-inbox-row])')) {
    return null
  }
  return key
}
