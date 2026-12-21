import { afterEach, expect, it } from 'vitest'
import {
  createQueuedMessageTestRig,
  QUEUED_RIG_CALLER
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import {
  hostTestAttachParams,
  hostTestOperationId
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { BotUpdate } from '../../shared/rpc-contract/bots-lifecycle-params'
import { updateBot } from '../runtime/rpc/methods/bots-update'
import type { RpcContext } from '../runtime/rpc/core'
import { makeTestBot } from './bot.test-fixture'
import {
  botLocation,
  createBotHarness,
  removeBotHarnessFixtures
} from './bot-home-default-follow.test-fixture'

afterEach(removeBotHarnessFixtures)

it.each(['claude', 'codex'] as const)(
  'unpins Opus Medium with a %s default and follows Codex medium without fast on the next turn',
  async (agent) => {
    const model = 'claude-opus-5-5'
    const target = {
      agent: 'codex' as const,
      launch: { model: 'gpt-6.2-sol', options: { effort: 'medium' } }
    }
    const sessionId = 'owner-home'
    const env = await createBotHarness(
      makeTestBot({
        agent,
        chatSessionId: sessionId,
        chatAgent: 'claude',
        launch: agent === 'claude' ? { model, options: { effort: 'high' } } : target.launch
      })
    )
    const location = botLocation(env.bot().folderWorkspaceId)
    const claude = { variable: 'CLAUDE_CONFIG_DIR', path: '/private-fixture/claude' } as const
    const codex = { variable: 'CODEX_HOME', path: '/private-fixture/codex' } as const
    const rig = await createQueuedMessageTestRig({
      agent: 'claude',
      sessionId: 'side-chat',
      location,
      restartable: true,
      hostDeps: {
        resolveSwitchAccountHome: async (target) => (target === 'codex' ? codex : claude),
        onProviderSwitched: env.wiring.onProviderSwitched,
        resolveDefaultTargetSelection: env.wiring.resolveDefaultTargetSelection
      }
    })
    try {
      setStructuredAgentSessionHost(rig.host)
      const params = hostTestAttachParams(null, {
        agent: 'claude',
        provider: 'claude',
        accountHome: claude,
        location,
        options: { model, effort: 'medium', permissionMode: 'ask' }
      })
      delete params.providerHandle
      Object.assign(params.envelope, { sessionId, clientOperationId: hostTestOperationId() })
      expect(
        await rig.host.create(QUEUED_RIG_CALLER, params, { botLaunchSource: 'chat' })
      ).toMatchObject({ ok: true })
      const side = rig.store.getRecord('side-chat')
      const request = BotUpdate.parse({ botId: env.bot().id, updates: { homeInherit: true } })
      const runtime = {
        bots: { assertEnabled: () => env.bots.assertEnabled(), list: () => [env.bot()] },
        ensureStructuredAgentSessionHost: async () => undefined,
        requireStore: () => ({ getSettings: () => ({}) })
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the isolated Home mutation uses this context.
      const ctx = { runtime, caller: { kind: 'local-cli' } } as unknown as RpcContext
      await expect(updateBot(request, { ...ctx, caller: { kind: 'desktop' } })).rejects.toThrow(
        'owner CLI'
      )
      expect(rig.store.getRecord(sessionId)).toMatchObject({
        botLaunchSource: 'chat',
        options: { effort: 'medium' }
      })
      expect(await updateBot(request, ctx)).toMatchObject({
        home: {
          sessionId,
          changed: true,
          agent,
          options:
            agent === 'claude'
              ? { model, effort: 'high' }
              : { model: 'gpt-6.2-sol', effort: 'medium' }
        }
      })
      expect(await updateBot(request, ctx)).toMatchObject({ home: { changed: false } })
      expect(rig.store.getRecord(sessionId)).toMatchObject({
        botLaunchSource: 'bot',
        permissionMode: 'ask',
        options: { model, effort: agent === 'claude' ? 'high' : 'medium' }
      })
      if (agent === 'claude') {
        await env.bots.update(env.bot().id, target)
      }
      expect(rig.store.getRecord(sessionId)?.provider).toBe('claude')
      expect((await rig.send('Next turn', undefined, { sessionId }).result).ok).toBe(true)
      await eventually(() => expect(rig.dispatch.mock.calls).toHaveLength(1))
      expect(rig.store.getRecord(sessionId)).toMatchObject({
        provider: 'codex',
        permissionMode: 'ask',
        botLaunchSource: 'bot',
        options: { model: 'gpt-6.2-sol', effort: 'medium' }
      })
      expect(rig.store.getRecord(sessionId)?.options?.fastMode).not.toBe('true')
      expect(env.bot().chatSessionId).toBe(sessionId)
      expect(rig.store.getRecord('side-chat')).toEqual(side)
    } finally {
      setStructuredAgentSessionHost(null)
      await rig.dispose()
    }
  }
)
