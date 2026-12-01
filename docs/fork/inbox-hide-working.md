# Inbox hide working

Activity → Inbox hides working rows by default. Select **Show working (N)** or press `v` to bring them back. The count includes only hidden rows that match the current view, host and search filters. Background monitoring and rows that need attention stay visible.

Both desktop Inbox entry points share the setting. It survives reloads in the same profile via `orca.activity-inbox.show-working`. The toggle changes which rows are displayed; it does not change read status or archive any rows.

The [Inbox model and toolbar](../../src/renderer/src/components/activity/inbox/) apply the filter without changing host subscriptions or adding IPC.
