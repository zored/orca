import { getOrcaCliCommandNameForPlatform } from '../../cli/orca-cli-command-name'
import type { TuiAgentConfigSource } from './tui-agent-config-types'

export const CODEX_TUI_AGENTS = {
  codex: {
    detectCmd: 'codex',
    promptInjectionMode: 'argv',
    // Why: without it clap reads `- [ ] …`/`-zz` as flags, `exec`/`help` as subcommands, and a trailing `--image` takes the prompt.
    argvPromptSeparator: '--',
    windowsInputRecordPasteNewline: 'alt-enter',
    preflightTrust: 'codex',
    draftPasteReadySignal: 'codex-composer-prompt',
    draftPasteReadyTimeoutMs: 20_000,
    submitRetryDelayMs: 1200
  },
  'codex-api': {
    detectCmd: 'codex',
    launchCmd: 'orca codex-api',
    launchCmdByPlatform: {
      linux: `${getOrcaCliCommandNameForPlatform('linux')} codex-api`
    },
    promptInjectionMode: 'argv',
    argvPromptSeparator: '--',
    windowsInputRecordPasteNewline: 'alt-enter',
    draftPasteReadySignal: 'codex-composer-prompt',
    draftPasteReadyTimeoutMs: 20_000,
    submitRetryDelayMs: 1200
  }
} satisfies Record<'codex' | 'codex-api', TuiAgentConfigSource>
