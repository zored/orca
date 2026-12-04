---
name: beads-project-work
description: Mirror project work into the local Beads graph when creating, continuing, or finishing Orca Items and Runs.
---

# Beads project work

Use native Orca Items and Runs as the source of truth. After creating, continuing, or finishing a project Item, use its stable `uid` and exact local `projectId` from `orca project setups`. Then run:

```sh
python3 "$HOME/Library/Application Support/orca/beads/rollout.py" --item-uid "$ITEM_UID" --project "$PROJECT_ID"
```

Reuse the same Item for the same piece of work; use the existing Run and session when continuing. Native Dispatch links on the Item are mirrored to the same bead. Do not launch, approve, reclaim, or close native work through Beads. A failed mirror can be retried after correcting its cause; do not repeat the original native action.

Run `rollout.py --reconcile --project "$PROJECT_ID"` to catch up after missed updates. Reconciliation refreshes known bindings only; still mirror each newly planned Item immediately to bind it to its project.

For a new local project, the first sync lazily initializes one graph. Never guess the project for an ambiguous Item, mirror the desktop resources folder separately, or create a replica on another host. Leave Integrator and the remote /app forest to vkdoc. When a host is unavailable, leave work and ownership unchanged.
