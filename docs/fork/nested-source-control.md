# Nested repositories in Source Control (W26)

Open Source Control in a folder project or a group folder workspace. Expand a nested repository
and select a changed file to read its patch. Clean repositories stay hidden, and a failed Git read
gets its own row. This section never registers projects or offers Git write actions; attached
worktrees keep their existing cards and controls.

Refresh to rescan immediately. Opening the panel or returning focus reuses a snapshot for up
to 15 seconds. Scans run on the folder's host (local Orca or a paired Orca runtime with this
patch). A legacy direct SSH connection needs a paired runtime on that host for this view.
The native mobile app has no new Source Control screen.

Discovery checks four directory levels, up to 150 repositories or error rows and 4,096 entries.
Each repository is checked once by canonical path. A symlink can point outside the folder if its
target is itself a checkout with a `.git` directory or file; discovery does not walk external
directories. Broken links and unreadable repositories are reported. Scans use four concurrent
status reads per folder and a 30-second budget; bounded status or patch reads report failures
rather than silently showing partial data.

## Next upstream merge

[Upstream PR #52761](https://github.com/stablyai/orca/pull/52761) was open on 2026-12-06. It
offers to register discovered repositories and embeds normal Source Control for registered
checkouts. It does not read changes in unregistered repositories or follow checkout symlinks.
If upstream lands a replacement, verify both kinds of folder workspace, linked worktrees outside
the folder, the read-only boundary, and host routing before dropping this fork code. Keep the
import scanner's current behavior separate from read-only discovery.
