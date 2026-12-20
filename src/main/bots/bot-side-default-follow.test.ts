import { afterEach, expect, it } from 'vitest'
import { computeAgentSessionPayloadFingerprint } from '../../shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
import {
  createQueuedMessageTestRig,
  QUEUED_RIG_CALLER
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import {
  hostTestAttachParams,
  hostTestOperationId
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { makeTestBot } from './bot.test-fixture'
import {
  botLocation,
  createBotHarness,
  removeBotHarnessFixtures
} from './bot-home-default-follow.test-fixture'

const claudeHome = { variable: 'CLAUDE_CONFIG_DIR', path: '/private-fixture/claude' } as const
const codexHome = { variable: 'CODEX_HOME', path: '/private-fixture/codex' } as const
afterEach(removeBotHarnessFixtures)

it('switches a newly founded inheriting side chat and preserves a same-value override and a legacy side chat', async () => {
  const options = { model: 'sonnet', effort: 'medium' }
  const env = await createBotHarness(
    makeTestBot({
      agent: 'claude',
      launch: { model: options.model, options: { effort: options.effort } }
    })
  )
  const location = botLocation(env.bot().folderWorkspaceId)
  const launches = new Map<string, Readonly<Record<string, string>> | undefined>()
  const rig = await createQueuedMessageTestRig({
    agent: 'claude',
    restartable: true,
    location,
    wrapAdapter: (adapter) => ({
      ...adapter,
      acquire: (input) => {
        launches.set(input.identity.sessionId, input.options)
        return adapter.acquire(input)
      }
    }),
    hostDeps: {
      resolveSwitchAccountHome: async (target) => (target === 'codex' ? codexHome : claudeHome),
      resolveDefaultTargetSelection: env.wiring.resolveDefaultTargetSelection
    }
  })
  try {
    for (const sessionId of ['inheriting-chat', 'explicit-chat', 'legacy-chat']) {
      const params = hostTestAttachParams(null, {
        agent: 'claude',
        provider: 'claude',
        accountHome: claudeHome,
        location,
        options
      })
      delete params.providerHandle
      Object.assign(params.envelope, { sessionId, clientOperationId: hostTestOperationId() })
      expect(
        await rig.host.create(
          QUEUED_RIG_CALLER,
          params,
          sessionId === 'legacy-chat' ? {} : { botLaunchSource: 'bot' }
        )
      ).toMatchObject({ ok: true })
    }
    const fields = { key: 'effort', value: 'medium' }
    expect(
      await rig.host.setOption(QUEUED_RIG_CALLER, {
        envelope: {
          sessionId: 'explicit-chat',
          clientOperationId: hostTestOperationId(),
          expectedRuntimeFence: 1,
          payloadFingerprint: computeAgentSessionPayloadFingerprint({
            method: 'agentSession.setOption',
            sessionId: 'explicit-chat',
            fields
          })
        },
        ...fields
      })
    ).toMatchObject({ ok: true })
    expect(rig.store.getRecord('explicit-chat')?.botLaunchSource).toBe('chat')
    await env.bots.update(env.bot().id, {
      agent: 'codex',
      launch: { model: 'gpt-6.3-astra', options: { effort: 'medium' } }
    })
    for (const [sessionId, provider] of [
      ['inheriting-chat', 'codex'],
      ['explicit-chat', 'claude'],
      ['legacy-chat', 'claude']
    ]) {
      const count = rig.dispatch.mock.calls.length
      expect((await rig.send('Next turn', undefined, { sessionId }).result).ok).toBe(true)
      await eventually(() => expect(rig.dispatch.mock.calls).toHaveLength(count + 1))
      expect(rig.store.getRecord(sessionId)?.provider).toBe(provider)
      expect(launches.get(sessionId)).toMatchObject({
        model: provider === 'codex' ? 'gpt-6.3-astra' : 'sonnet',
        effort: 'medium'
      })
    }
  } finally {
    await rig.dispose()
  }
})
