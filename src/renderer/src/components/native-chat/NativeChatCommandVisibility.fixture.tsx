import { defineFixture } from '../../component-fixtures/component-fixture'
import { NativeChatMessageList } from './NativeChatMessageList'
import type { NativeChatLiveSession } from './session/terminal/read/native-chat-live-session-contract'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'

let timestamp = 1_800_000_000_000
function row(
  id: string,
  role: NativeChatMessage['role'],
  ...blocks: NativeChatMessage['blocks']
): NativeChatMessage {
  return { id, role, source: 'transcript', timestamp: timestamp++, blocks }
}

const review =
  'Automatic approval review approved (risk: low, authorization: high): Read the manifest.'
const head = JSON.stringify({ message: review })
const session: NativeChatLiveSession = {
  messages: [
    row('prompt', 'user', { type: 'text', text: 'Check the build scripts.' }),
    row(
      'progress',
      'assistant',
      { type: 'text', text: 'I found two build targets.' },
      {
        type: 'tool-call',
        name: 'exec_command',
        input: { cmd: 'cat package.json' },
        state: 'completed'
      },
      { type: 'tool-result', output: 'build:client, build:server' }
    ),
    row('review', 'system', {
      type: 'text',
      text: review,
      tone: 'warning',
      providerFrame: {
        provider: 'codex',
        kind: 'notification:guardianWarning',
        payload: { head, byteLength: head.length, digest: 'fixture', truncated: false }
      }
    }),
    row(
      'failed',
      'assistant',
      { type: 'tool-call', name: 'Bash', input: { command: 'pnpm build:client' }, state: 'failed' },
      { type: 'tool-result', output: 'Missing dependency', isError: true }
    ),
    row('command', 'assistant', {
      type: 'tool-call',
      name: 'Bash',
      input: { command: 'pnpm build:server' },
      state: 'running'
    })
  ],
  agent: 'codex',
  sessionId: 'fixture',
  status: 'ready',
  readPhase: 'ready',
  hasMore: false,
  loadingEarlier: false,
  olderHistoryGeneration: 0,
  loadEarlier: async () => 'applied'
}

function commands(nativeChatHideCommands: boolean) {
  return defineFixture({
    width: 520,
    store: { settings: { ...getDefaultSettings('/home/fixture'), nativeChatHideCommands } },
    render: () => (
      <div className="native-chat-appearance flex h-96 flex-col">
        <NativeChatMessageList session={session} isWorking expandSignal={false} />
      </div>
    )
  })
}

export const hidden = commands(true)
export const shown = commands(false)
