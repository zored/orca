# Beads bridge

Optional standalone Python 3 adapter for macOS, Linux and [native Windows](WINDOWS.md). Install Beads 1.3.4 or newer with `bd update --claim`, and use an existing Orca CLI and workspace. Run the adapter on the **execution host** that owns the native Orca Run; in a paired environment run it inside that environment, not via `worker-start --on`. The adapter pins RPCs to that host's local runtime.

Use a dedicated embedded Beads queue, not an application's product checkout. Set `ORCA_CLI_COMMAND` to the executable for the active runtime, `BEADS_BRIDGE_BD` if `bd` is not on PATH, and `ORCA_BACKGROUND_LAUNCH=1` for background smoke tests. The queue must already be initialized with `bd init`; use `bd --sandbox create` to create a bead. Beads metrics and automatic pushes are disabled for adapter calls.

## Existing coordinator owns dispatch

Run `register` from the Run's coordinating Orca session. The bridge claims the ready bead and registers just one native Task. It stores the Run, Task, caller and runtime ID in the queue. Give the coordinator the IDs; it uses Orca's own gate and dispatch commands. Any gate should be created before handing off the Task; the adapter does not approve gates.

```sh
python3 bridge.py --queue "$QUEUE" register "$BEAD" --run-id "$RUN" --repo "$REPO" --workspace "$WORKSPACE" --owner "$ORCA_SESSION"
python3 bridge.py --queue "$QUEUE" track "$BEAD"
python3 bridge.py --queue "$QUEUE" status "$BEAD"
python3 bridge.py --queue "$QUEUE" accept "$BEAD" --run-id "$RUN" --attempt "$ATTEMPT" --revision "$REVISION" --dispatch-id "$DISPATCH"
```

`track` only reads that Run and adopts a unique native Dispatch for the registered Task; it never launches work. `accept` is explicit and only closes a claim after native success for the matching Dispatch, attempt and revision. Repeating acceptance returns the recorded result.

## Adapter starts a worker

The legacy launch flow below is only available on macOS and Linux. Use native Orca dispatch on Windows.

Use `start` instead of `register`, with `--agent codex`. To run a pre-created native Task, add `--task-id`; the Task must be ready before an adapter claim. `--item N` requires an open item on the same runtime and an eligible bot chat. It does not link a card on a different runtime.

Retry `start` or `register` with identical parameters after an adapter crash. If no unique native receipt can be found, the adapter stops without creating another Task or Dispatch. Work is never automatically reclaimed or moved. Rotate an adapter-started revision with `supersede` (same inputs as `accept` except Dispatch) only after it is safe to start again.

### Explicit re-attach after a runtime ID changes

From the original coordinator chat, use `status` to read the existing Run, attempt, revision and old runtime ID. For an active Task created with `register`, reconnect the **same queue** to the restored runtime on the same host:

```sh
python3 bridge.py --queue "$QUEUE" reattach "$BEAD" --run-id "$RUN" --attempt "$ATTEMPT" --revision "$REVISION" --previous-runtime-id "$OLD_RUNTIME"
```

Re-attach verifies the coordinator's bound Run, exact Task and title nonce, workspace and Beads claim. It returns `runtime_reattached` with a receipt stored in `runtimeMigrations`, including old and new runtime IDs. It does not recreate or dispatch work, copy graphs, approve gates, or change the claim.

### Change coordinators without creating a new Run

Use the same queue on the owning host. The owner of the project approves one exact successor session and stops the previous coordinator from issuing commands. Record the bridge status and native `orca orchestration run-show --id "$RUN" --full --json` before changing ownership; a missing heartbeat or matching chat title is not approval. Do not run another native `run-use` while the handoff is in progress.

From the approved successor's chat in the registered workspace, with no other Run bound:

```sh
python3 bridge.py --queue "$QUEUE" reattach "$BEAD" --run-id "$RUN" --attempt "$ATTEMPT" --revision "$REVISION" --previous-runtime-id "$OLD_RUNTIME" --previous-owner "$OLD_HANDLE" --previous-generation "$GENERATION" --successor "$NEW_SESSION" --item-uid "$ITEM_UID" --task-id "$TASK" --dispatch-id "$DISPATCH"
```

`OLD_HANDLE` is the native `coordinator_handle` (use the saved `config.from` if the native handle is null); `GENERATION` is the native `consumer_generation`. `NEW_SESSION` is the full `orca_session_id:…` address. The current runtime may equal the previous one. If no Dispatch exists, omit `--dispatch-id`: the bead must already carry the exact `orca_item_uid` and `orca_project`, and the Item must belong to the registered chat. If a Dispatch exists, it must be linked to the Item in native Orca. Do not add links or metadata merely to make an unverified handoff pass.

The bridge records the handoff before calling native `run-use`. It records the new owner only after Orca confirms the new binding. Run `track` and `accept` from the recorded coordinator's chat; the old owner is refused. If interrupted, retry the identical command from the same successor. A completed retry returns the same receipt (old/new handle, runtime and consumer generation) without another `run-use`. A changed binding or conflicting handoff requires inspection, not a new Run.

## Native Items to Beads (Mac)

Use the coordinator skill to bind a new native Item to its exact project when planning it. `rollout.py --reconcile --project <projectId>` refreshes existing bindings after missed lifecycle updates. Repeat `--project` to cover multiple approved projects in one scheduled job. Reconcile only visits known bindings and never starts native work. Data stays under `~/Library/Application Support/orca/beads`.

For a canceled Item with an existing project binding, reconciliation reports settled Dispatches from other projects in `ignoredForeignDispatches` and does not mirror them. It keeps the native links intact and never treats an unknown workspace as proof of a foreign project.

See [Windows setup](WINDOWS.md) for native Windows-owned graphs and Task Scheduler. Mac-owned graphs stay on Mac even when a native worker runs on Windows.
