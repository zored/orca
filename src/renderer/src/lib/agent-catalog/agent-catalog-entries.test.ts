import { describe, expect, it } from 'vitest'
import {
  normalizeDefaultTuiAgent,
  pickTuiAgent
} from '../../../../shared/agent-launch/catalog/tui-agent-selection'
import { resolveAgentLaunchCommand } from '../../../../shared/agent-launch/startup/tui-agent-launch-command'

describe('legacy Codex account isolation', () => {
  it('reads the old provider without restarting it on a different account', () => {
    const preferred = normalizeDefaultTuiAgent('codex-api')
    expect(preferred).toBe('codex-api')
    expect(pickTuiAgent(preferred, ['codex', 'opencode'])).toBeNull()
    const options = { cmdOverrides: {}, platform: 'darwin', shell: 'posix' } as const
    expect(resolveAgentLaunchCommand({ ...options, agent: 'codex-api' }).ok).toBe(false)
    expect(resolveAgentLaunchCommand({ ...options, agent: 'codex' }).ok).toBe(true)
    expect(resolveAgentLaunchCommand({ ...options, agent: 'opencode' }).ok).toBe(true)
  })
})
