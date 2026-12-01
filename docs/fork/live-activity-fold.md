# Fold live chat activity

Robbo wanted to reveal live progress on demand. Chat behavior offers collapse of the live activity detail, separate from hiding in-progress assistant prose. The live activity line still exposes a control to open the detail.

- [Live activity row](../../src/renderer/src/components/native-chat/messages/reasoning/NativeChatTurnActivityLine.tsx) reads `nativeChatCollapseLiveActivity`; [chat behavior search](../../src/renderer/src/components/settings/chat/chat-behavior-search.ts) uses `components.settings.nativeChat.collapseLiveActivity` and its description. Uses existing desktop settings path, no new IPC.
- If upstream replaces the reasoning/activity line, keep the user setting as the initial disclosure policy and preserve manual expansion. Do not apply it to message streaming or confuse it with the Find-only override.
- Manual check: run a live tool turn, expand and collapse its activity, then compare with the setting off. No dedicated test in the fork commit.

Commit: `0a2e47b71de` (earlier fork replay `63732d3a500`).
