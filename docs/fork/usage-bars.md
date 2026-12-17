# Usage bars

Robbo wanted Claude and OpenAI usage readable at a glance: wide, square-cornered bars even in Compact mode. The last width request was ~125 px per meter, down from 250 px, with the tracks filling the status-bar height. Claude's session and weekly tracks split the compact height 2:1; the weekly track can carry a separate Fable fill. Keep reset countdowns and the pace comparison; the compact treatment uses a zone instead of the old hairline marker.

- In [StatusBarUsageArea](../../src/renderer/src/components/status-bar/StatusBarUsageArea.tsx), stretch the usage area and dropdown trigger as well as the [provider segment](../../src/renderer/src/components/status-bar/usage/StatusBarProviderSegment.tsx). [The meter](../../src/renderer/src/components/status-bar/usage/status-bar-usage-window.tsx) owns the 125 px column; `usage-meter.tsx` owns the fills. Width-driven collapse and the user's Compact/Verbose choice are separate inputs.
- Use **Visible providers** (`statusBar.visibleProviders`, persisted `statusBarItems`) to hide Cursor without signing out. No Cursor is the desired setup, not a fork-wide default: [upstream defaults](../../src/shared/status-bar/status-bar-defaults.ts) still include Cursor, including a one-time migration. The fork adds no usage IPC.
- In v1.4.289, the roster detail meter lives in [usage-roster-metrics.tsx](../../src/renderer/src/components/status-bar/usage/usage-roster-metrics.tsx). Grouped usage pools keep their own reset countdowns in Verbose mode.
- In v1.4.312, the Usage popover can switch machines and shows blocked pools dimmed. Both use the existing fork meter layout and pace labels.
- After a merge, keep upstream owner/account resolution, new icons and error affordances. Reapply the fork sizing through the full ancestor chain and check off-layout measuring uses the same width. These two status-bar components conflicted in `fe17fd5cced`.
- Checks: `usage-pace.test.ts`, `StatusBarProviderSegment.test.tsx`, and the Usage Levels fixture. In a running renderer, measure both provider bars at a fixed viewport, narrow it to exercise collapse, and verify Cursor is absent after hiding it.

Commits: `4e1b4f11b17`, `5af57064f97`, `90ba40580c9`, `ac793118cf1`, `58794febf0a`, `3d228803d13`, `516d1015a1e`; fork merge `fe17fd5cced`.
