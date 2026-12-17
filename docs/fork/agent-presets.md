# Plugin agent presets

Robbo wanted one-click agent/model/effort combinations in the new-tab menu. A plugin can add a named group of presets above the built-in agents. Selecting a preset retunes an empty same-agent chat; otherwise it launches through that agent's normal chat or terminal path. Unavailable agents stay disabled.

- [Plugin API reference](../reference/plugin-host-api.md) documents host API 1.11 `agentPresets.set`; the optional manifest hook is `contributes.agentPresets`. Use `orca.host.has('agentPresets.set')` for compatibility; older hosts reject the new manifest key. Preset state is transient and scoped to the plugin; disable/uninstall prunes it.
- [Main IPC](../../src/main/ipc/plugins/plugin-agent-preset-ipc.ts), `src/main/plugins/agent-presets/`, preload `plugins-bridge.ts`, renderer `PluginAgentPresetMenuItems.tsx` and `native-chat-preset-target.ts` are the end-to-end path. Preserve `plugins:agentPresetsState` and its changed event. The menu has localized availability labels; preset labels/shortcut hints are plugin data, with hints display-only.
- Merge host declarations, manifest schemas, generated types and host runtime wiring together. Keep the lazy schema boundary from `bea911538a8`. In `fe17fd5cced`, preserve upstream lazy frame IPC beside preset registration in `plugins.ts` and regenerate `resources/plugins/declarative/orca-testing.mjs` from source rather than picking one binary.
- In v1.4.289, the new-tab menu passes the active tab ID to its lazy body. The empty-chat target uses the new transcript hook to count visible and pending rows.
- In v1.4.291, the session hook keeps the empty-chat preset target while reading the command menu only when the upstream transport is readable and visible.
- In v1.4.312, preset IPC uses the same registrar as upstream plugin handlers. Preset registration keeps upstream's startup rollback and marketplace initialization.
- Smoke with a test plugin: register, update and remove a group; select in empty/non-empty chats and with an unavailable agent. For remote execution verify the fork orcad template, which supplies host code; the new-tab UI is desktop-only.

Commits: `268381be5f9`, `bea911538a8`, `fe17fd5cced` (earlier fork replay `3af4e7ad2a3`).
