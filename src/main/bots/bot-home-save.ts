import { randomUUID } from 'node:crypto'
import { join, posix } from 'node:path'
import { readFile } from 'node:fs/promises'
import { isAgentSessionId } from '../../shared/agent-session/identity/agent-session-id'
import type { BotHomeOf } from '../../shared/bots/bot-home-of'
import type { Bot } from '../../shared/bot-types'
import { BOT_HOME_SAVE_TIMEOUT_MS } from '../../shared/bots-global-settings'
import { fenceQuotedText } from '../../shared/quoted-text-fence'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import type { StructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-host'
import { writeStructuredAgentSessionOrcaNote } from '../native-chat/agent-session-wire/structured-agent-session-orca-note'
import { deliver } from './bot-chat-delivery'
import { botHomeFolder, localBotHomeFilesystem, type BotHomeFilesystem } from './bot-home'
import { BOT_ORCA_CLI } from './bot-preamble'
import { watchBotTurnEnds } from './bot-run-turn-watch'

const SAVED = 'HOME_HANDOFF_SAVED'

function journalFile(sessionId: string): string {
  if (!isAgentSessionId(sessionId)) {
    throw new Error('Invalid Home Chat identifier.')
  }
  return posix.join('memory', 'journal', `home-${sessionId}.md`)
}

export function botHomeSavePrompt(next: string, of: BotHomeOf): string {
  return [
    '[Orca: Save this Home Chat before it is replaced. This turn is only for the handoff.]',
    of === 'owner'
      ? `Read MEMORY.md and refresh it from this conversation. Add any unsaved owner decisions and preferences as dated lines. Replace entries the conversation made outdated and remove entries that turned wrong. For both replacement and removal, first run \`${BOT_ORCA_CLI} bot memory forget --fact '<the old entry’s words>'\` and confirm it succeeded. For replacements, then add the corrected dated line to MEMORY.md. Do not delete entries by editing the file directly, since Orca restores those lines.`
      : 'Read MEMORY.md for context. Record this teammate’s decisions and preferences in their handoff line. Make no changes to the owner’s MEMORY.md based on a teammate conversation.',
    `After refreshing memory, append exactly one dated Markdown list line to ${journalFile(next)}. Include the open topics, any outstanding decisions, where the discussion stopped, and references to relevant items. If nothing is open, say so. Leave out secrets.`,
    `Reply with ${SAVED} only after the writes and any forget commands succeed. If you cannot save, explain the failure. Do not start another Home Chat or continue the work in this turn.`
  ].join('\n\n')
}

export async function readBotHomeHandoff(
  fs: Pick<BotHomeFilesystem, 'readText'>,
  folder: string,
  sessionId: string
): Promise<string | null> {
  if (!isAgentSessionId(sessionId)) {
    return null
  }
  const text = await fs.readText(join(folder, journalFile(sessionId)))
  const line = text?.trimEnd().split('\n').at(-1)
  return line ? `[Orca: Where the previous Home Chat stopped.]\n${fenceQuotedText(line)}` : null
}

export async function saveBotHome(
  host: StructuredAgentSessionHost,
  bot: Bot,
  of: BotHomeOf,
  old: string,
  next: string
): Promise<void> {
  const folder = botHomeFolder(bot)
  const path = join(folder, journalFile(next))
  await localBotHomeFilesystem.makeDirectory(join(folder, 'memory', 'journal'))
  const prior = (await localBotHomeFilesystem.readText(path)) ?? ''
  const watch = watchBotTurnEnds(host)
  let timedOut = false
  let queued: { messageId: string; fingerprint: string } | undefined
  const timeout = setTimeout(() => {
    timedOut = true
    watch.dispose()
  }, BOT_HOME_SAVE_TIMEOUT_MS)
  timeout.unref()
  try {
    const { outcome, fingerprint } = await deliver(
      host,
      host,
      bot.id,
      old,
      botHomeSavePrompt(next, of),
      {
        kind: 'agent',
        senders: [],
        orchestration: null
      }
    )
    if (outcome.kind === 'refused') {
      throw new Error(outcome.refusal.message)
    }
    if (outcome.kind === 'queued') {
      queued = { messageId: outcome.queued.messageId, fingerprint }
    }
    const end = await watch.next({
      sessionId: old,
      clientMessageId: outcome.clientMessageId,
      fingerprint
    })
    if ('unavailable' in end) {
      throw new Error(`The save turn could not be verified (${end.unavailable}).`)
    }
    if (end.outcome !== 'success' || end.message.trim() !== SAVED) {
      throw new Error(
        end.error || end.message || 'The save turn did not confirm that it saved the handoff.'
      )
    }
    const text = await readFile(path, 'utf8')
    if (
      !text.startsWith(prior) ||
      !/^- \d{4}-\d{2}-\d{2}\b[^\r\n]+$/u.test(text.slice(prior.length).trim())
    ) {
      throw new Error('The save turn did not append one dated journal line.')
    }
    await readFile(join(folder, 'MEMORY.md'), 'utf8')
  } catch (error) {
    if (queued) {
      const { messageId, fingerprint } = queued
      await host
        .conversation(old)
        .then(({ journal }) =>
          host.serialize(old, async () => {
            const card = await journal.queuedMessages.get(messageId)
            if (card && agentSessionSendBodyFingerprint(old, card.body) === fingerprint) {
              await journal.queuedMessages.withdraw([messageId])
            }
          })
        )
        .catch((cause: unknown) =>
          console.error('[bots] Could not withdraw failed Home Chat save prompt', cause)
        )
    }
    const message = timedOut
      ? 'The save turn timed out.'
      : error instanceof Error
        ? error.message
        : String(error)
    throw new Error(`Could not save the old Home Chat: ${message}`, { cause: error })
  } finally {
    clearTimeout(timeout)
    watch.dispose()
  }
}

export async function reportBotHomeReplacementFailure(
  host: StructuredAgentSessionHost,
  sessionId: string,
  error: unknown
): Promise<void> {
  console.error('[bots] Home Chat replacement failed', sessionId, error)
  await writeStructuredAgentSessionOrcaNote(host, sessionId, `home-replace:${randomUUID()}`, {
    kind: 'status',
    tone: 'error',
    text: `Home Chat replacement failed. ${error instanceof Error ? error.message : String(error)}`
  })
}
