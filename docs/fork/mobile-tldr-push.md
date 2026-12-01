# Mobile TLDR notifications

Robbo wanted the phone to show what finished, without opening every chat. A successful turn can supply its own TLDR as the phone notification body; no TLDR means the existing body. The status/push contract checks the final line for the `**TLDR:**` prefix and a supported status emoji and caps the stored preview at 280 code points. Keep approval, failure and interruption copy, push filters, privacy settings and desktop notification text unchanged.

- [Activity TLDR contract](../../src/shared/agent-status/contracts/activity-turn-tldr.ts) and `agent-status-types.ts` carry the summary through structured completion, saved journal status and `worktree.ps` sources for [Inbox](activity-inbox.md).
- [Structured mobile attention](../../src/main/runtime/agent-session/lifecycle/structured-agent-session-mobile-attention.ts) and [terminal pushes](../../src/main/runtime/push/notifications/terminal-agent-phone-push.ts) converge on [notification options](../../src/main/ipc/notifications/notification-options.ts) and the existing dispatcher. Match late transcript data to the same completion edge/turn identity; never reuse a prior turn's TLDR. Keep `onlyWhenAgentNeedsInput` and [worker mute](worker-mute.md) ahead of delivery.
- After a journal/RPC merge, preserve optional fields for older hosts, include TLDR in status equality/projection, and keep approval actions and navigation intact. This is a host-side body override; no mobile preference or i18n key was added here.
- Check structured and terminal completions, a late reply followed by a new turn, and a real paired phone with and without notification filters. Compare desktop copy for the same event.

Commits: `f956f2f0a27`, `aac4dff116e`; changelog `f6a986612c6`, `d054758c5a1`.
