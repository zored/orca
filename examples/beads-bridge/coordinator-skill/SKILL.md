---
name: beads-project-work
description: Own and recover Beads bindings for a Beads-enabled Orca project.
---

# Beads project work

## Coordinator start prompt

> You coordinate `#<project> <host> <scope>` and own its Beads bridge. Read the handoff, then check the existing graph and native Orca state before acting. Verify that every bead maps to a real Item in the exact project. Own binding and recovery of existing Runs, Tasks and Dispatches; create native gates where needed and report mismatches to your coordinator. Do not start a separate bridge chat or create Items or Dispatches to fill binding gaps.

Use this prompt for new coordinator chats and for a fresh chat replacing one at the context limit. Keep the same title. The title helps route the handoff; it does not grant ownership of a Run or prove a binding. The outgoing coordinator records the project, graph, Item UID, bead ID, open Run/Task/Dispatch and gate IDs, and any pending decision.

Integrator on kaleidoscope-ide is owned by vkdoc: inspect and recover there, using its existing graph and queue. Do not run the Mac mirror for Integrator. Existing graphs stay on their owning hosts. bot:orca maintains the bridge and adapter, not the projects' operational bindings.

## Local Item mirror

Use native Orca Items and Runs as the source of truth. After creating, continuing, or finishing a project Item, use its stable `uid` and exact local `projectId` from `orca project setups`. Then run:

```sh
python3 "$HOME/Library/Application Support/orca/beads/rollout.py" --item-uid "$ITEM_UID" --project "$PROJECT_ID"
```

Reuse the same Item and Run when continuing. Native Dispatch links on the Item are mirrored to the same bead. Use native Orca commands for the gates and any human decisions; never approve a human gate through Beads. A failed mirror can be retried after correcting its cause; do not repeat the original native action.

For Windows-owned projects, follow the [Windows setup](../WINDOWS.md) to pin the profile and use native Python, `orca.exe` and `bd.exe`. Executing a Mac Item on Windows does not transfer its ownership or graph.

Run `rollout.py --reconcile --project "$PROJECT_ID"` to catch up after missed updates. Reconciliation refreshes known bindings only; still mirror each newly planned Item immediately to bind it to its project.

For a new Beads-enabled local project, the first sync lazily initializes one graph. Never guess the project for an ambiguous Item, mirror the desktop resources folder separately, or create a replica on another host. When a host is unavailable, leave work and ownership unchanged.

## Recovery

- For a mirrored Item, recover the binding from bead metadata: `orca_item_uid`, `orca_project`, and `orca_bindings` (Run/Task/Dispatch IDs derived from native Dispatch links). The graph is under `beads/projects/<sha256(exact projectId)>` in the local Orca profile. An empty binding list does not prove a pre-Dispatch Run or Task: check the handoff and native state.
- For a registered bridge attempt, read `bridge.py status` on the owning host. Compare the Item UID, Run, Task, Dispatch and gates against native Orca. If only the runtime changed, use `bridge.py reattach` from the recorded chat.
- If the coordinator changed, get the project owner's approval for one exact successor session. From that chat in the same workspace, use [guarded succession](../README.md#change-coordinators-without-creating-a-new-run). Pass the saved attempt and revision, the native owner and consumer generation from `run-show --full`, and the verified Item/Task/Dispatch IDs. The bridge calls Orca's `run-use` itself. Don't rebind in parallel or infer authority from a title or missing heartbeat. Keep the receipt with the handoff; retry the same command if interrupted. If any identity can't be confirmed, escalate to bot:orca without starting new work.
