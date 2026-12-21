import { defineFixture } from '@/component-fixtures/component-fixture'
import { fixtureCos } from '@/component-fixtures/fixture-bot-panel'
import { stubBots } from '@/component-fixtures/fixture-bots'
import { useAppChromeLayout } from '@/app-shell/chrome/use-app-chrome-layout'
import { useGlobalKeybindings } from '@/hooks/app-commands/use-global-keybindings'
import { useFloatingWorkspacePanel } from '@/components/floating-terminal/workspace/use-floating-workspace-panel'
import { setLocalRuntimeCapabilitiesForTests } from '@/runtime/hosts/capabilities/local-runtime-capabilities'
import { STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY } from '../../../../shared/agent-session/capabilities/agent-session-runtime-capabilities'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { setBotChatLaunchPlace } from './bot-chat-launch-place'
import BotChatLaunchDialog from './BotChatLaunchDialog'

const bot = {
  ...fixtureCos,
  launch: { model: 'claude-sonnet-4-6', options: { effort: 'medium' } },
  permissionMode: 'full-access' as const
}
const workspaceId = folderWorkspaceKey(bot.folderWorkspaceId)
const agents = ['claude', 'codex'] as const

function LaunchSurface() {
  const layout = useAppChromeLayout()
  const floatingWorkspace = useFloatingWorkspacePanel()
  useGlobalKeybindings({ layout, floatingWorkspace })
  return (
    <div className="h-96 bg-background">
      <div data-native-chat-root>
        <textarea aria-label="Chat prompt" data-native-chat-prompt-editor />
      </div>
      <BotChatLaunchDialog />
    </div>
  )
}

export const keyboard = defineFixture({
  width: 1024,
  store: {
    activeView: 'terminal',
    activeWorktreeId: workspaceId,
    activeWorkspaceKey: null,
    detectedAgentIds: [...agents],
    localDetectedAgentIdsByContext: { host: [...agents], 'host\u0000all-agents': [...agents] },
    ensureDetectedAgents: async () => [...agents]
  },
  setup: () => {
    setBotChatLaunchPlace(null)
    setLocalRuntimeCapabilitiesForTests([STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY])
    stubBots([bot], undefined, {
      results: {
        'agentSession.options': {
          provider: 'codex',
          models: [],
          current: { model: 'gpt-5.4', effort: 'high', permissionMode: 'ask' }
        }
      }
    })
  },
  render: () => <LaunchSurface />
})

export const home = defineFixture({
  ...keyboard,
  interact: () => setBotChatLaunchPlace({ bot, workspaceId, mode: 'home' })
})
