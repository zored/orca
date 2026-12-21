# Agent Tree

Open **Agent Tree** from Inbox or with Option+Shift+A on macOS (Alt+Shift+A on Windows and Linux). Press the shortcut again to leave Activity and return to Workspaces. The tree opens in Activity with the **Last hour** filter selected. Clear that filter to see older sessions. Click a bot to open its Home Chat, or use its chevron to see workspaces, coordinators, sessions and Items. Shift-click a chevron to fold or unfold its descendants too.

Hover a chat or bot name for the latest TLDR. Opening a chat copies its Orca ID. The **Live** label means the host reports a running provider or connected terminal; other chats stay readable. Search can match the TLDR as well as the title, host or provider.

The close icon closes the chat or terminal on its owning host. It does not delete chat history. An empty group's close icon only hides it in the current tree. Home chats aren't listed separately and cannot be closed from the tree.

The tab uses Inbox's workspace and session subscriptions and the bot Items reader. Inactive tabs don't start readers. Each host gets its own root; a host with a `king` bot uses that bot as its root. Workspace lineage and linked bot projects place workspace groups under bots without merging records from different hosts. Orca's parent pane references and coordinator naming convention identify coordinators.

In v1.4.291, the Home-open callback copies the chat ID once Home opens, including when a shared bot's host lists it later. Leaving the page cancels the pending open.
