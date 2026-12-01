# Inbox hide working

Status: planned. Uncommitted local experiment; not shipped by either audited fork ref.

Robbo wanted the Inbox queue to center on work needing triage. Hide `working` rows by default, show how many matching rows are hidden, and let toolbar or `v` restore them. Apply after host/search/read/archive filtering. A row leaving the visible list due to a status change must not leave the keyboard selection stranded.

- [Inbox model and toolbar](../../src/renderer/src/components/activity/inbox/) are the reapply seam: `inbox-model.ts`, `InboxPanel.tsx`, `InboxToolbar.tsx`, `inbox-keyboard.ts` and `inbox-local-state.ts`. The draft persists `orca.activity-inbox.show-working` and uses `activity.inbox.showWorking*` copy. Presentation-only; preserve host subscriptions, read flags, archived rows and status types. No IPC.
- Planned checks: working/needs-me/completed combinations, matching hidden count with other filters, reload of the toggle, editable/IME guards and selection on live transitions. No commit or settled verification.
