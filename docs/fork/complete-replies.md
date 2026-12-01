# Show messages only when complete

Robbo wanted to follow tool progress without watching answer text stream. Settings → Appearance → Chat → **Show messages only when complete** defaults on, including profiles where the key is absent. Explicit off restores live assistant prose. This is a desktop presentation switch; tool activity and the underlying streamed turn remain live.

- [Assistant row](../../src/renderer/src/components/native-chat/messages/rows/NativeChatAssistantMessageRow.tsx) gates rendering on the streaming state, not on whether content exists. In `v1.4.283`, bot-answer detection comes from the shared `useNativeChatBotAnswers` hook. [Default settings](../../src/shared/settings/default-global-settings.ts) and shared appearance settings define `nativeChatShowMessagesOnlyWhenComplete`; [settings search](../../src/renderer/src/components/settings/appearance/chat/chat-appearance-search.ts) registers `settings.appearance.chat.showMessagesOnlyWhenComplete` and its description. Uses existing settings persistence with no new IPC.
- During a merge, port the condition to the new assistant prose owner and preserve explicit false. Keep tools, errors and transcript ingestion separate. Apply [TLDR fold](tldr-fold.md) to completed text using the same parser.
- Check a long turn with tool calls, a final answer, and a second turn with the toggle off. Reload to check persistence. No dedicated test in this commit.

Commit: `5e889f2831b` (local).
