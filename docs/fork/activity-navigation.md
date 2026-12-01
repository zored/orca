# Activity list navigation and folding

Robbo wanted to scan Activity without using a mouse. In the regular Activity list, Option+Up/Down moves among visible threads, including virtualized rows off screen. Group controls allow folding or unfolding all groups. This predates the separate [Inbox](activity-inbox.md) queue.

- [Activity thread list](../../src/renderer/src/components/activity/thread-list/) owns `use-activity-thread-keyboard.ts`, `activity-thread-virtual-items.ts`, collapse context and toolbar; [SidebarAgentsList](../../src/renderer/src/components/activity/sidebar/SidebarAgentsList.tsx) and the full-page view reuse the logic. Accessible list copy includes `activity.list.label`; no new IPC.
- During list/virtualizer changes, move by visible stable thread IDs, then scroll/mount/focus the destination. Preserve user folds and input, terminal, dialog and IME ownership. Wire both Activity entry points.
- Check `activity-thread-virtual-items.test.ts`; exercise navigation from outside and inside the list, across the viewport boundary, with collapsed groups and open editors.

Commits: `0a2e47b71de`, `ac793118cf1`, `c777a8b6887`.
