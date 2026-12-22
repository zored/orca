import type {
  NativeChatBlock,
  NativeChatMessage
} from '../../../../../../shared/native-chat/native-chat-types'
import { isNativeChatOrcaCard } from '../../../../../../shared/native-chat/native-chat-orca-card'
import { isNativeChatAskCall } from '../../../../../../shared/native-chat/input/questions/native-chat-ask-row'
import { pairToolBlocks } from '../../../../../../shared/native-chat/tools/native-chat-tool-pairs'
import { nativeChatNoticeLook } from '../../../../../../shared/native-chat/transcript/notices/native-chat-notice'

export function withoutLiveCommands(message: NativeChatMessage): NativeChatMessage {
  if (
    message.role === 'user' ||
    message.from ||
    isNativeChatOrcaCard(message) ||
    !message.blocks.some(
      (block) =>
        block.type === 'tool-call' ||
        block.type === 'tool-result' ||
        (block.type === 'text' && (block.presentation === 'command-output' || block.providerFrame))
    )
  ) {
    return message
  }
  const keep = new Set<NativeChatBlock>()
  for (const { call, result } of pairToolBlocks(message.blocks)) {
    if (
      result?.isError ||
      (call && (call.state === 'failed' || call.endedAs || isNativeChatAskCall(call)))
    ) {
      if (call) {
        keep.add(call)
      }
      if (result) {
        keep.add(result)
      }
    }
  }
  const blocks = message.blocks.filter((block) => {
    if (block.type === 'tool-call' || block.type === 'tool-result') {
      return keep.has(block)
    }
    if (block.type !== 'text' || block.failure || block.orcaStop || block.tone === 'error') {
      return true
    }
    if (block.presentation === 'command-output') {
      return block.tone === 'warning'
    }
    if (message.role === 'system' && block.providerFrame) {
      // Codex sends successful automatic reviews on the same warning channel as denials.
      const notice = nativeChatNoticeLook(block, message.id)
      return !(
        notice.kind === 'settled-permission' &&
        notice.agent === 'Codex' &&
        notice.decision === 'approved'
      )
    }
    return true
  })
  return blocks.length === message.blocks.length ? message : { ...message, blocks }
}
