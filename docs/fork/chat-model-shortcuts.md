# Chat model and effort shortcuts

Robbo wanted to step model and reasoning effort without opening the picker. Default `Mod+Alt+.` / `,` step model; `Mod+Alt+=` / `-` step effort. Only the focused chat changes. The operation stops at the ends and skips unsupported options.

- [Bindings](../../src/shared/keybindings/definitions-core-4.ts) are `chat.nextModel`, `chat.previousModel`, `chat.nextEffort`, `chat.previousEffort`. Shortcuts uses the existing keybinding store and title map. The [picker integration](../../src/renderer/src/components/native-chat/session/options/controls/) includes `use-native-chat-session-option-step-shortcuts.ts` and `native-chat-session-option-step.ts`.
- Reapply to upstream's picker write path; keep pending state, errors and Claude's model-switch confirmation. These shortcuts do not add a write IPC or bypass picker/provider rules. Preserve platform Mod mapping and user overrides.
- In v1.4.291, shortcut stepping stays in the picker; pending model and effort labels use upstream's harness-switch state.
- Check keyboard stepping, both ends, unsupported effort and confirmation on the focused chat; a second chat and a terminal should remain unchanged.

Commits: `befc242a339`, `e496d7fa281` (earlier fork replay `4f675bf3c10`).
