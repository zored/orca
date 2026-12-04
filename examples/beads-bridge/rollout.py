#!/usr/bin/env python3
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
from uuid import UUID


ITEM_STATUS = {
    "planned": "open",
    "in_progress": "in_progress",
    "needs_you": "blocked",
    "waiting": "blocked",
    "done": "closed",
    "canceled": "closed",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def invoke(argv, *, cwd=None, env=None, json_output=True, lock=()):
    result = subprocess.run(
        argv, cwd=cwd, env=env, text=True, capture_output=True, timeout=90, pass_fds=lock
    )
    if result.returncode:
        raise ValueError(result.stderr.strip() or result.stdout.strip() or f"Exit {result.returncode}")
    return json.loads(result.stdout) if json_output else None


def orca(*words):
    env = {key: value for key, value in os.environ.items() if key not in ("ORCA_ENVIRONMENT", "ORCA_PAIRING_CODE")}
    response = invoke([env["ORCA_CLI_COMMAND"], *words, "--environment", "local", "--json"], env=env)
    require(response["ok"], str(response.get("error")))
    return response["result"]


def native_item(uid, project_id, *, bound):
    item = orca("bot", "item", "show", uid)["item"]
    require(item["uid"] == uid, "Orca did not return the exact item UID.")
    all_setups = orca("project", "setups", "--host", "local")["setups"]
    setups = [row for row in all_setups if row["setupState"] == "ready" and row["projectId"] == project_id]
    require(len(setups) == 1, "Require one ready local Orca setup for the exact projectId.")
    require(
        not project_id.endswith("/vkdoc/integrator"),
        "Integrator graph authority must be chosen by vkdoc.",
    )
    repo_id = setups[0]["repoId"]
    bindings = []
    foreign_dispatches = []
    for link in item.get("links", []):
        if link["kind"] != "dispatch":
            continue
        worker = orca("orchestration", "worker-show", "--dispatch", link["ref"], "--full")
        dispatch = worker.get("dispatch") or {}
        workspace = (worker.get("projection") or {}).get("workspace") or {}
        workspace_id = workspace.get("id") or (worker.get("worker") or {}).get("worktreeId") or ""
        linked_repo, separator, workspace_path = workspace_id.partition("::")
        if (separator and linked_repo and workspace_path and linked_repo != repo_id
                and bound and item["status"] == "canceled"
                and link.get("state") in ("completed", "failed", "stopped", "canceled")):
            foreign_dispatches.append(link["ref"])
            continue
        require(workspace_id.startswith(f"{repo_id}::"), f"Dispatch {link['ref']} does not prove this project.")
        require(dispatch.get("runId") and dispatch.get("taskId"), "Native Dispatch lacks a Run/Task binding.")
        bindings.append((dispatch["runId"], dispatch["taskId"], link["ref"]))
    return item, sorted(bindings), sorted(foreign_dispatches)


def sync(args, root, lock, db):
    row = db.execute("SELECT project FROM items WHERE uid=?", (args.item_uid,)).fetchone()
    require(row is None or row == (args.project,), "Item is already bound to a different project.")
    item, bindings, foreign_dispatches = native_item(args.item_uid, args.project, bound=row is not None)
    assignee = item["owner"]["name"]
    require(assignee, "Orca Item has no owner.")
    db.execute("INSERT OR IGNORE INTO items VALUES (?, ?)", (args.item_uid, args.project))
    row = db.execute("SELECT project FROM items WHERE uid=?", (args.item_uid,)).fetchone()
    require(row == (args.project,), "Item is already bound to a different project.")
    for run, task, _ in bindings:
        db.execute("INSERT OR IGNORE INTO tasks VALUES (?, ?, ?)", (run, task, args.item_uid))
        row = db.execute("SELECT uid FROM tasks WHERE run=? AND task=?", (run, task)).fetchone()
        require(row == (args.item_uid,), "Run/Task already belongs to a different Item.")
    db.commit()

    graph = root / "projects" / hashlib.sha256(args.project.encode()).hexdigest()
    graph.mkdir(parents=True, exist_ok=True)
    dolt = graph / "dolt-root"
    dolt.mkdir(exist_ok=True)
    env = {key: value for key, value in os.environ.items() if not key.startswith(("BD_", "BEADS_", "DOLT_", "GIT_"))}
    env.update(BEADS_DIR=str(graph / ".beads"), DOLT_ROOT_PATH=str(dolt), BD_DISABLE_METRICS="1")

    def bd(*words, json_output=True):
        executable = os.environ.get("BEADS_BRIDGE_BD", str(root / "bin" / "bd"))
        argv = [executable, "--sandbox", *words]
        if json_output:
            argv.append("--json")
        return invoke(argv, cwd=graph, env=env, json_output=json_output, lock=(lock,))

    metadata_path = graph / ".beads" / "metadata.json"
    if not metadata_path.is_file():
        bd("init", "--prefix", "orca", "--skip-agents", "--skip-hooks", "--non-interactive", json_output=False)
    require(json.loads(metadata_path.read_text())["dolt_mode"] == "embedded", "Graph is not local embedded Beads.")

    bead_id = f"orca-{UUID(args.item_uid).hex}"
    meta = {
        "orca_item_uid": args.item_uid, "orca_project": args.project,
        "orca_item_status": item["status"], "orca_item_version": item["version"],
        "orca_bindings": [dict(zip(("runId", "taskId", "dispatchId"), entry)) for entry in bindings],
    }
    rows = bd("list", "--all", "--id", bead_id, "--limit", "0")
    status = ITEM_STATUS[item["status"]]
    title = "Orca: " + item["title"]
    if not rows:
        bd("create", "--id", bead_id, "--title", title, "--assignee", assignee, "--metadata", json.dumps(meta))
        observed = {"status": "open", "title": title, "assignee": assignee, "metadata": meta}
    else:
        require(len(rows) == 1 and rows[0]["id"] == bead_id, "Unexpected Beads lookup result.")
        observed = rows[0]
        old = observed.get("metadata") or {}
        require(old.get("orca_item_uid") == args.item_uid, "Bead ID already belongs to other work.")
        meta = {**old, **meta}
    expected = {"status": status, "title": title, "assignee": assignee, "metadata": meta}
    if any(observed.get(key) != value for key, value in expected.items()):
        bd(
            "update", bead_id, "--if-status", observed["status"], "--status", status,
            "--title", title, "--assignee", assignee, "--metadata", json.dumps(meta),
        )
    result = {"bead": bead_id, "project": args.project, "status": status,
              "assignee": assignee, "bindings": meta["orca_bindings"]}
    if foreign_dispatches:
        result["ignoredForeignDispatches"] = foreign_dispatches
    return result


def reconcile(args, root, lock, db):
    rows = db.execute("SELECT uid FROM items WHERE project=? ORDER BY uid", (args.project,)).fetchall()
    failed = False
    for (uid,) in rows:
        args.item_uid = uid
        try:
            print(json.dumps(sync(args, root, lock, db)))
        except (KeyError, OSError, ValueError, sqlite3.Error, subprocess.TimeoutExpired) as error:
            db.rollback()
            print(f"{uid}: {error}", file=sys.stderr)
            failed = True
    return int(failed)


def main():
    parser = argparse.ArgumentParser(description="Mirror native Orca Items into their local project graph.")
    parser.add_argument("--project", dest="projects", action="append", required=True, help="Exact Orca projectId; repeat for reconciliation")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--item-uid", type=lambda value: str(UUID(value)))
    mode.add_argument("--reconcile", action="store_true", help="Refresh existing bindings for the listed projects")
    args = parser.parse_args()
    if not args.reconcile and len(args.projects) != 1:
        parser.error("--item-uid requires exactly one --project")
    require(sys.platform == "darwin", "Graph authority is on Mac; do not create a replica.")
    os.umask(0o077)
    root = Path.home() / "Library" / "Application Support" / "orca" / "beads"
    root.mkdir(parents=True, exist_ok=True)
    with (root / "rollout.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        with sqlite3.connect(root / "rollout.sqlite3") as db:
            db.execute("CREATE TABLE IF NOT EXISTS items (uid TEXT PRIMARY KEY, project TEXT NOT NULL)")
            db.execute("CREATE TABLE IF NOT EXISTS tasks (run TEXT, task TEXT, uid TEXT NOT NULL, PRIMARY KEY(run, task))")
            if args.reconcile:
                failed = 0
                for args.project in dict.fromkeys(args.projects):
                    failed |= reconcile(args, root, lock.fileno(), db)
                return failed
            args.project = args.projects[0]
            print(json.dumps(sync(args, root, lock.fileno(), db)))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyError, OSError, ValueError, sqlite3.Error, subprocess.TimeoutExpired) as error:
        sys.exit(str(error))
