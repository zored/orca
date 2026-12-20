# Bot chats

In a bot workspace, choose **Choose agent and model…** from the new-tab menu, or press
Command+Option+Shift+N (Ctrl+Alt+Shift+N on Linux and Windows). Pick a provider, model
and effort together, or choose **Use bot defaults** to follow the bot on later turns.

**Replace Home Chat** uses the same picker. Press Command+Option+H (Ctrl+Alt+H on
Linux and Windows) from the bot workspace. **Use current Home settings** copies the
current Home's agent and launch choices into the replacement. An explicit choice is
saved on the replacement chat. The previous Home stays in history.

`orca chat close --session <id>` closes the tab without a GUI. Its conversation
stays in history. A bot chat can keep running after its tab closes. To stop the
running chat agents and dispatched workers of a bot, use `orca bot stop --bot <name>`.
The command reports partial stops, including workers kept open or whose stop could
not be confirmed. A proven unexpected idle exit settles a launched worker's Dispatch.
Chats assigned work directly and workers waiting behind a usage-limit hold keep
their existing continuation behavior.

After a merge, open a side chat with an explicit model and effort, replace Home from
its current settings and from a new provider selection, then find the old Home in
history. Repeat against an owned remote bot. In scratch data, close a chat with the
CLI, reopen its history, and stop a bot with an active worker.
