# Coordinator worker mute

Robbo wanted attention on the coordinating chat, not every dispatched worker. Coordinator-launched workers are muted by default for alerts (including phone pushes) and unread badges. **Notify for this worker** opts the current dispatch in; a new dispatch starts under the global policy. Ordinary agent sessions keep their existing notification policy.

- [Shared dispatch policy](../../src/shared/orchestration/workers/dispatched-worker-attention.ts) uses dispatch identity. [Notification settings](../../src/shared/notifications/notification-settings-types.ts) carry `muteCoordinatorWorkers` and `unmutedCoordinatorWorkerDispatchIds`. Preferences are editable from local and server Notifications panes; the tab menu uses `CoordinatorWorkerNotificationMenuItem.tsx`. Copy is in `settings.notifications.*` and the worker menu's locale entries.
- Preserve both the host gate ([notification options](../../src/main/ipc/notifications/notification-options.ts), structured/terminal phone paths and host client-settings RPC) and renderer gate (`structured-attention-dispatch.ts`, `dispatch-terminal-notification.ts`, workspace-attention slice). Filtering only the final toast still leaves false unread badges and can leak mobile pushes.
- Merge settings type/default/normalization, wire shape and status projection together. Do not key exceptions by tab title, agent name or worktree. Preserve other notification filters.
- Check `dispatched-worker-attention.test.ts`; compare local and server-dispatched workers before/after opt-in, then start a fresh dispatch and compare an ordinary chat.

Commit: `77ea26714b9`; release notes `541d65e1ccb`.
