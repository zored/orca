import { keyTokenFromInput } from './input-key-identities'
import { hasModifier } from './parser'
import type { KeybindingInput } from './types'

export function macBotShortcutIndex(
  input: KeybindingInput,
  platform: NodeJS.Platform
): number | null {
  if (
    platform !== 'darwin' ||
    !hasModifier(input, 'meta') ||
    hasModifier(input, 'control') ||
    hasModifier(input, 'alt') ||
    hasModifier(input, 'shift') ||
    input.doubleTapModifier
  ) {
    return null
  }
  const digit = keyTokenFromInput(input, platform)
  return digit && /^[0-9]$/.test(digit) ? (digit === '0' ? 9 : Number(digit) - 1) : null
}
