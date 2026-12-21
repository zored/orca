# Bot chats

Choose **Use bot defaults** in the + menu to start a chat. On Windows and Linux, Ctrl+0
does the same in a bot workspace and resets zoom elsewhere. On macOS, Command+0
[opens the tenth bot](bot-navigation.md). To pick a model, use **Choose agent and model…** or press
Command+Option+Shift+B (Ctrl+Alt+Shift+B on Linux and Windows). Pick a provider, model
and effort together, or choose **Use bot defaults** to follow the bot on later turns.

**Replace Home Chat** uses the same picker. Press Command+Option+Shift+H (Ctrl+Alt+Shift+H on
Linux and Windows) from the bot workspace. **Use current Home settings** shows the
Home's agent, model, effort and permission and carries its saved launch choices and permission
into the replacement. **Use bot defaults** follows the bot. Pick an agent or model to
save an explicit setup on the new Home. The previous Home stays in history. If another
action has already replaced Home, reopen the dialog to review its settings.

### Home Chat rotation

Confirming **Replace Home** closes the picker. You can keep working in another chat
or project while the bot saves. You can also reopen Home to watch the save. A second
request for the same Home won’t start another replacement. Manual and automatic
replacements leave your new selection alone if you switch tabs.

Before replacing Home, Orca gives the old chat one turn to save the handoff. The bot adds
unsaved owner decisions and preferences to `MEMORY.md`, corrects outdated entries, and
removes entries that no longer apply. It uses `orca bot memory forget --fact` before removing
or replacing an entry because Orca restores lines removed by a direct edit. Then it appends a
dated line in `memory/journal/` with the open topics and where the discussion stopped. The
new Home reads the refreshed memory and receives that journal line on its first turn.
Teammate Homes save their own handoff without editing the owner's `MEMORY.md`.

**Replace Home Chat**, `orca bot new-chat`, `/bot-ok`, and rotation all use this save step. A
CLI command run by the old Home returns a scheduled result so that its own turn can end.
If the save fails, Orca reports the error and leaves the old Home in place. The existing
replacement hands over active Runs, waits, items, queued messages, and automations.

Orca rotates Homes at 200,000 context tokens after five idle minutes by default. Change
the delay under **Settings → Bots → Home Chat rotation delay**, in the server's section if
that server hosts the bot. A running turn, an open prompt, or an item in Needs you keeps the old Home.
Automatic rotation uses **Use current Home settings**.

Codex and Claude can auto-rotate. Other agents qualify whenever they also report an absolute
context token count. Kiro V3 reports only a percentage, so it and agents with no count never
auto-rotate. A Home row in the sidebar shows the percentage when Orca knows the count and
window size, or **No usage data** when it cannot compute the share.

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

`orca chat close --session <id>` closes the tab without a GUI. For a paired host,
add `--environment <host>` to both the close command and `orca agent read <id>`
to verify the conversation remains in history. The CLI advertises structured
session support for the close request. A bot chat can keep running after its tab closes. To stop the
running chat agents and dispatched workers of a bot, use `orca bot stop --bot <name>`.
The command reports partial stops, including workers kept open or whose stop could
not be confirmed. A proven unexpected idle exit settles a launched worker's Dispatch.
Chats assigned work directly and workers waiting behind a usage-limit hold keep
their existing continuation behavior.

After a merge, open a side chat with an explicit model and effort, replace Home from
its current settings and from a new provider selection, then find the old Home in
history. Repeat against an owned remote bot. In scratch data, close a chat with the
CLI, reopen its history, and stop a bot with an active worker.

To check rotation, use a scratch Codex or Claude Home with at least 200,000 context tokens.
Set the delay to one minute and check the sidebar percentage. Keep an owner question open
past the delay, then answer it and wait for the new idle interval. Check the journal line,
the new Home's model and effort, and its access to an active item. For a manual replacement,
give the old Home a new preference and reverse a saved one. Check that the new Home knows
both current preferences. Interrupt a save turn and confirm Orca keeps the old Home.
