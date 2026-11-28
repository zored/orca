export function activityTurnTldr(prose: string): string | undefined {
  const text = prose.trimEnd()
  const line = text.slice(text.lastIndexOf('\n') + 1)
  return /^\*\*TLDR:\*\*[ \t]+(?:\u2705|\u23F3|\u26D4|\u2753)/u.test(line)
    ? Array.from(line.slice(0, 560)).slice(0, 280).join('')
    : undefined
}
