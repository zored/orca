# TLDR-first replies

Robbo wanted to read the answer first and expand the detail only when needed. **Collapse replies with a TLDR** is opt-in on desktop and mobile. A recognized TLDR becomes the preview, without its marker; the eye control opens the full reply. Replies with no usable TLDR render as before.

- [Shared parser](../../src/shared/native-chat/transcript/folding/native-chat-tldr.ts) is used by the desktop [assistant row](../../src/renderer/src/components/native-chat/messages/rows/NativeChatAssistantMessageRow.tsx) and mobile [answer prose](../../mobile/src/session/native-chat/transcript/message-content/MobileNativeChatAnswerProse.tsx). Keep mobile disclosure text scaling and accessibility state.
- Desktop: `nativeChatCollapseTldr`; `components.settings.nativeChat.collapseTldr`, `nativeChat.tldr.showFull` and `nativeChat.tldr.showLess` are the copy seams. Mobile: `orca:nativeChatText` / `collapseTldr`, bridged by page storage; `settings.nativeChatSettingsScreen.collapseTldr` and `chat.tldr.*`. No new IPC.
- When upstream moves prose rendering, reuse its surface around the shared parser and keep the opt-in on both devices. Compose with [completion-only replies](complete-replies.md) and [Find reveal](find-reveal.md); never use the folded preview as the sole search corpus.
- In v1.4.291, mobile English copy keeps `chat.tldr` beside the new bot context and memory tidy-up labels.
- In v1.4.312, the mobile chat's new row layout keeps TLDR folding on settled assistant prose. The TLDR switch stays in chat text settings. The Chat/TUI preference now uses upstream's Default agent view card.
- Checks: `native-chat-tldr.test.ts`, `native-chat-text-settings.test.tsx` and `MobileNativeChatAnswerProse.test.tsx`; manually expand/fold a TLDR, open a non-TLDR reply and reload the setting on both surfaces.

Commits: `85f2aad4b7d`, `0b17562f9a1`, `8d9063fca0d`, `bea911538a8` (stable mobile theme compatibility).
