# Bot chats

In a bot workspace, Command+0 (Ctrl+0 on Windows and Linux) opens a chat with the bot's
defaults. Elsewhere it resets zoom. To pick a model, use **Choose agent and model…** or press
Command+Option+Shift+N (Ctrl+Alt+Shift+N on Linux and Windows). Pick a provider, model
and effort together, or choose **Use bot defaults** to follow the bot on later turns.

**Replace Home Chat** uses the same picker. Press Command+Option+Shift+H (Ctrl+Alt+Shift+H on
Linux and Windows) from the bot workspace. **Use current Home settings** copies the
current Home's agent and launch choices into the replacement. An explicit choice is
saved on the replacement chat. The previous Home stays in history. Compare the current
Home's provider, model and effort with **Use bot defaults** before clicking **Replace Home**.

In either dialog, pick a model and effort, expand **Model presets**, then click **Save
selection** beside one of the ten slots. Command+Option+Shift+1–9 or 0 (Ctrl+Alt+Shift
on Windows and Linux) selects that slot in either dialog, including in the open picker.
Click **Start chat** or **Replace Home** to confirm. Slots stay in the local profile and
store only provider, model and effort. Rebind them in **Settings → Shortcuts → Bot model preset**.

To unpin the owner's existing Home, run `orca bot set --bot king --home-inherit`.
Use the flag on its own after setting the bot's defaults. The command reports the
Home ID and next-turn settings. `--json` includes `home.changed` (false on repeat).
The current turn finishes on its original provider. The next turn follows the bot,
including later changes to its provider, model and effort. The same chat keeps its
history and permissions. Side chats keep their own settings. A missing Home is an error.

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
