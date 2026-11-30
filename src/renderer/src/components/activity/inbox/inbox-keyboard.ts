import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import { INPUT_PROXY_SELECTOR, isEditableTarget } from '@/lib/text-input/focus/editable-target'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'

const LAYOUT_KEYS: Record<string, string> = {
  ф: 'a',
  т: 'n',
  г: 'u',
  р: 'h',
  о: 'j',
  л: 'k',
  с: 'c',
  а: 'f',
  д: 'l',
  к: 'r',
  ы: 's',
  п: 'g',
  ш: 'i',
  ч: 'x',
  я: 'z',
  ц: 'w',
  е: 't',
  '.': '/'
}

const COMMANDS = {
  a: 'all',
  n: 'needs-me',
  u: 'unread',
  h: 'hosts',
  f: 'row-host',
  l: 'label',
  '/': 'search',
  escape: 'back',
  z: 'undo',
  c: 'clear',
  r: 'retry',
  t: 'background',
  x: 'archive-row',
  ' ': 'mark-read',
  s: 'sleep',
  w: 'open',
  enter: 'open',
  k: 'previous',
  arrowup: 'previous',
  j: 'next',
  arrowdown: 'next',
  i: 'inbox',
  g: 'activity'
} as const

type InboxCommand = (typeof COMMANDS)[keyof typeof COMMANDS] | 'archive'
const keyCommands = new Map<string, InboxCommand>(Object.entries(COMMANDS))

export function inboxKeyCommand(
  event: KeyboardEvent,
  scope: Element,
  search: HTMLInputElement | null = null
): InboxCommand | null {
  const target = event.target
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    isImeOwnedKeyboardEvent(event) ||
    !(target instanceof HTMLElement) ||
    !scope.contains(target) ||
    hasVisibleOverlay({ ignoreDismissed: true })
  ) {
    return null
  }
  if (target === search && event.key === 'Escape') {
    return 'back'
  }
  if (isEditableTarget(target) || target.closest(`${INPUT_PROXY_SELECTOR}, .monaco-editor`)) {
    return null
  }
  const literal = event.key.toLowerCase()
  const key = LAYOUT_KEYS[literal] ?? literal
  if (event.shiftKey) {
    return key === 'a' && !event.repeat ? 'archive' : null
  }
  if ((key === 'enter' || key === ' ') && target.closest('button:not([data-inbox-row])')) {
    return null
  }
  const command = keyCommands.get(key) ?? null
  if (event.repeat && command !== 'previous' && command !== 'next') {
    return null
  }
  return command
}
