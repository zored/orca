# Find reveals collapsed content

Robbo wanted Find to reach text inside collapsed chat disclosures and return to the previous reading state on close. The reveal applies while native-chat Find is open; opening Find does not mutate stored disclosure choices.

- [Find context](../../src/renderer/src/components/native-chat/viewport/find/native-chat-find-query.ts) and `NativeChatSurface.tsx` scope reveal to that chat. [Disclosure store](../../src/renderer/src/components/native-chat/messages/disclosure/native-chat-disclosure-store.ts), expanded turns, message rows and tool windows consume the temporary override. No IPC, setting or locale change.
- Port the context together with transcript virtualization and disclosure consumers. Keep the user override separate from the effective open state; do not write to the disclosure store during Find. Preserve any disclosure opt-outs intentionally used by controls that are not search results.
- In v1.4.291, the Find-open context stays separate from the normalized query. Tool runs only draw every row in visible chats, and bot update cards keep the upstream deferred reveal.
- Check `native-chat-disclosure-store.test.tsx`; find text inside a collapsed turn, code/details or TLDR reply, select the hit, close Find and verify that pre-existing open and closed choices return.

Commit: `1e4b2adb817` (local).
