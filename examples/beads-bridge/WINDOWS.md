# Windows execution with a Mac-owned graph

Windows runs work for desktop, stream, d100h, vr-game, orca and orca-vr. Keep integrator, hrtech-backend and vk-ws-tools, including their task data, off Windows. Keep shared-fs on Mac.

## State and ownership

The Mac coordinator owns the native Orca Item: its UID, owner, status, version and links. Use the exact ready Mac project ID from `orca project setups --environment local --json`. Windows execution state comes from the native Run, Task and Dispatch on the runtime that issued those IDs. Read it with Orca, and relay its receipt through the coordinator. A Windows-local task number cannot identify a Mac Item.

The single graph for a project stays under `~/Library/Application Support/orca/beads/projects/<sha256(projectId)>` on Mac. Do not run `bd init`, `bridge.py` or `rollout.py` on Windows for this flow. Do not copy the Beads graph, SQLite database, or bot data.

## Reconcile

On Mac, bind the Item once with `rollout.py --item-uid <uid> --project <projectId>`. The SQLite index rejects a second project for that UID. The graph lock serializes writes, and the UID always maps to the same `orca-<uuid-without-hyphens>` bead. Scheduled reconcile only refreshes known Items from Orca. It does not dispatch workers or reclaim work on disconnect.

Have the Windows worker report the runtime, Run, Task and Dispatch IDs to the Mac coordinator. The coordinator verifies the receipt before updating the existing Mac Item through Orca. If a cross-runtime Dispatch cannot be resolved and verified as belonging to the Mac project's setup, keep the receipt in the existing Item's notes instead of adding a Dispatch link that the Mac adapter cannot validate. Automatic import of Windows-local Item state and Dispatch links is not implemented.

## Check on a real task

1. From Mac, run `orca agent list --environment windows --json` and `orca project setups --environment windows --json`. Confirm windy is reachable and the selected personal project is ready. On failure, leave the Item and its ownership unchanged.
2. Pick an existing authorized Mac Item for that project with a Windows task. Record the Mac Item UID and owner, and the Windows Run, Task and Dispatch IDs. If the Dispatch already exists, reuse it. Do not start another to test reconciliation.
3. On Mac, reconcile the exact project twice with `rollout.py --reconcile --project <projectId>`. Confirm both runs return the same bead ID and owner for the Item, and neither changes the Windows Dispatch count.
4. After the existing Windows task reports its result, verify the receipt and update the same Mac Item. Reconcile again. Confirm the bead still has the same UID and owner and follows the Mac Item's status and version. Check that Windows has no replica graph.

Windows probe (2026-12-04): `remote_runtime_unavailable: Could not connect to the remote Orca runtime.` Retried; no data copied and no live Windows task verified.
