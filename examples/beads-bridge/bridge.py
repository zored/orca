#!/usr/bin/env python3
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import socket
import sqlite3
import stat
import subprocess
import sys
import uuid

if sys.platform in ("darwin", "linux"):
    import fcntl


class Refused(Exception):
    pass


def require(condition, message):
    if not condition:
        raise Refused(message)


def placement(orca, repo_path, worktree_path):
    repos = orca("repo", "list", "--environment", "local")["repos"]
    hosts = orca("host", "list")["hosts"]
    setups = orca("project", "setups", "--host", "local", "--environment", "local")["setups"]
    repo_ids = {repo["id"] for repo in repos if Path(repo["path"]).resolve() == repo_path}
    local_hosts = {host["id"] for host in hosts if host["kind"] == "local"}
    candidates = [
        setup for setup in setups if setup["repoId"] in repo_ids
        and setup["hostId"] in local_hosts and setup["setupState"] == "ready"
    ]
    require(len(candidates) == 1, "Need exactly one ready local Orca setup for this repository.")
    setup = candidates[0]
    result = orca("worktree", "show", "--worktree", f"path:{worktree_path}", "--environment", "local")
    worktree = result["worktree"]
    require(
        worktree["repoId"] == setup["repoId"] and worktree.get("projectId") in (None, setup["projectId"])
        and worktree.get("projectHostSetupId") in (None, setup["id"]) and worktree["hostId"] == setup["hostId"]
        and Path(worktree["path"]).resolve() == worktree_path
        and not worktree.get("isArchived") and not worktree.get("isBare"),
        "Workspace does not belong to the ready local setup.",
    )
    return {
        "projectId": setup["projectId"], "hostId": setup["hostId"],
        "worktree": worktree["address"]["worktree"],
    }


def recover_task(orca, state):
    tasks = orca("orchestration", "task-list", "--run", state["runId"], "--environment", "local")["tasks"]
    matching = [task["id"] for task in tasks if task["title"] == state["taskTitle"]]
    require(len(matching) == 1, "Outcome uncertain: no unique native Task. No automatic retry.")
    return matching[0]


def task_dispatches(orca, run, task_id):
    matches = []
    cursor = []
    while True:
        listing = orca("orchestration", "worker-list", "--run", run, "--environment", "local", *cursor)
        matches.extend(worker for worker in listing["workers"] if worker["taskId"] == task_id)
        if not listing.get("nextCursor"):
            break
        cursor = ["--cursor", listing["nextCursor"]]
    return matches


def recover_dispatch(orca, state):
    task_id = state.get("taskId") or state["config"].get("nativeTaskId") or recover_task(orca, state)
    matches = task_dispatches(orca, state["runId"], task_id)
    require(len(matches) == 1, "Start outcome uncertain: no unique native Dispatch. No automatic retry.")
    return matches[0]


def caller_is(owner):
    session = os.environ.get("ORCA_AGENT_SESSION_ID")
    return bool(owner and (owner == os.environ.get("ORCA_TERMINAL_HANDLE") or
                           (session and owner in (session, f"orca_session_id:{session}"))))


def current_run(orca):
    return orca("orchestration", "run-current", "--environment", "local").get("runId")


def require_run_owner(orca, state):
    require(caller_is(state["config"]["from"]), "Run this command from the recorded coordinator's chat.")
    require(current_run(orca) == state["runId"], "Recorded coordinator no longer owns this Run.")


def reattach_binding(orca, state, record):
    config = state["config"]
    tasks = orca("orchestration", "task-list", "--run", state["runId"], "--environment", "local", "--full")["tasks"]
    task_title = f"Beads {record['id']} {state['attempt']}"
    matches = [task for task in tasks if task["task_title"] == task_title]
    require(len(matches) == 1 and matches[0]["id"] == state["taskId"] and
            matches[0]["run_id"] == state["runId"] and state["taskTitle"] == task_title,
            "Existing Run, Task or title nonce did not match the saved attempt.")
    target = placement(orca, Path(config["repo"]), Path(config["workspace"]))
    require(all(state[key] == value for key, value in target.items()), "Orca placement changed.")
    require(record["status"] == "in_progress" and record.get("assignee") == state["claimActor"],
            "Bead claim changed. No automatic reclaim.")
    dispatches = task_dispatches(orca, state["runId"], state["taskId"])
    require(len(dispatches) <= 1, "Existing Task has multiple Dispatches.")
    dispatch_id = dispatches[0]["dispatchId"] if dispatches else None
    require(state["phase"] != "dispatched" or dispatch_id == state["dispatchId"], "Existing Dispatch changed.")
    native_worktree = orca("worktree", "show", "--worktree", state["worktree"], "--environment", "local")["worktree"]
    if dispatch_id:
        worker = orca("orchestration", "worker-show", "--dispatch", dispatch_id, "--environment", "local", "--full")
        native_dispatch = worker["dispatch"]
        require((native_dispatch["id"], native_dispatch["runId"], native_dispatch["taskId"])
                == (dispatch_id, state["runId"], state["taskId"]),
                "Existing Dispatch belongs to a different Run or Task.")
        workspace = (worker.get("projection") or {}).get("workspace") or {}
        worker_workspace = workspace.get("id") or (worker.get("worker") or {}).get("worktreeId")
        require(worker_workspace == native_worktree["id"], "Existing Dispatch workspace changed.")
    return dispatch_id, native_worktree["id"]


def require_runtime(orca, runtime_id):
    require(orca("status", "--environment", "local")["runtime"]["runtimeId"] == runtime_id,
            "Native runtime changed during re-attach.")


def successor_workspace(successor, runtime_id):
    if sys.platform == "darwin":
        default_profile = Path.home() / "Library" / "Application Support" / "orca"
    else:
        default_profile = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "orca"
    profile = Path(os.environ.get("ORCA_USER_DATA_PATH") or default_profile)
    metadata = json.loads((profile / "orca-runtime.json").read_text())
    require(metadata["runtimeId"] == runtime_id, "Native runtime changed before successor lookup.")
    transports = metadata.get("transports") or [metadata.get("transport")]
    endpoints = [Path(transport["endpoint"]) for transport in transports
                 if transport and transport["kind"] == "unix"]
    require(len(endpoints) == 1 and endpoints[0].is_absolute() and metadata.get("authToken"),
            "No authenticated local Orca socket for successor lookup.")
    endpoint, = endpoints
    directory = endpoint.parent.lstat()
    endpoint_info = endpoint.lstat()
    require(stat.S_ISDIR(directory.st_mode) and directory.st_uid == os.getuid()
            and not directory.st_mode & 0o022 and stat.S_ISSOCK(endpoint_info.st_mode)
            and endpoint_info.st_uid == os.getuid(), "Untrusted local Orca socket.")
    request_id = uuid.uuid4().hex
    request = {"id": request_id, "authToken": metadata["authToken"], "method": "orchestration.partyLocation",
               "params": {"address": successor}}
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.settimeout(10)
        connection.connect(str(endpoint))
        connection.sendall((json.dumps(request) + "\n").encode())
        with connection.makefile("rb") as response:
            reply = json.loads(response.readline(65536))
    require(reply.get("id") == request_id and reply.get("ok"), "Native successor lookup failed.")
    location = reply["result"].get("location") or {}
    if (location.get("kind") == "chat" and
            f"orca_session_id:{location.get('sessionId')}" == successor):
        return location.get("worktreeId")
    return None


def succeed_coordinator(args, orca, state, runtime_id, record, save, dispatch_id, workspace_id):
    successor = args.successor
    session = os.environ.get("ORCA_AGENT_SESSION_ID")
    require(session and successor == f"orca_session_id:{session}",
            "Run succession from the exact approved successor's Orca session.")
    require(successor_workspace(successor, runtime_id) == workspace_id,
            "Successor must be one native chat in the registered workspace.")
    require((args.task_id, args.dispatch_id) == (state["taskId"], dispatch_id),
            "Handoff Task or Dispatch does not match native Orca.")
    item = orca("bot", "item", "show", args.item_uid, "--environment", "local")["item"]
    require(item["uid"] == args.item_uid and state.get("itemUid", args.item_uid) == args.item_uid,
            "Handoff Item UID does not match the existing attempt.")
    metadata = record.get("metadata") or {}
    require(metadata.get("orca_item_uid", args.item_uid) == args.item_uid
            and metadata.get("orca_project", state["projectId"]) == state["projectId"],
            "Bead belongs to a different Item or project.")
    linked = any(link["kind"] == "dispatch" and link["ref"] == dispatch_id for link in item["links"])
    registered_owner = state["config"]["from"].split(":", 1)[-1]
    require(linked if dispatch_id else (
        metadata.get("orca_item_uid") == args.item_uid and metadata.get("orca_project") == state["projectId"]
        and (state.get("itemUid") == args.item_uid or item["chat"]["id"] == registered_owner)
    ), "No verified Item binding for this attempt.")

    transfer = {
        "itemUid": args.item_uid, "projectId": state["projectId"], "taskId": args.task_id,
        "dispatchId": dispatch_id, "fromHandle": args.previous_owner, "toHandle": successor,
        "fromGeneration": args.previous_generation, "toGeneration": args.previous_generation + 1,
        "fromRuntimeId": args.previous_runtime_id, "toRuntimeId": runtime_id,
    }
    pending = state.get("pendingSuccession")
    require(pending is None or pending == transfer, "An existing handoff names a different successor or context.")
    require(not caller_is(state["config"]["from"]), "Succession requires a different coordinator session.")
    require(not any(caller_is(row.get("fromHandle")) or caller_is(row.get("previousBridgeOwner"))
                    for row in state.get("runtimeMigrations", [])),
            "A former coordinator cannot take this attempt back through the bridge.")
    native_run = orca("orchestration", "run-show", "--id", state["runId"], "--environment", "local", "--full")["run"]
    require(native_run["id"] == state["runId"] and native_run["legacy"] == 0, "Expected the existing non-legacy Run.")
    generation = native_run["consumer_generation"]
    current = current_run(orca)
    if pending and generation == transfer["toGeneration"] and current == state["runId"]:
        return transfer
    require(current is None, "Successor already owns a Run; run-use would change that binding.")
    native_handle = native_run["coordinator_handle"] or state["config"]["from"]
    require((native_handle, generation) == (args.previous_owner, args.previous_generation),
            "Native Run owner or generation changed; inspect the handoff again.")
    require_runtime(orca, runtime_id)
    state["pendingSuccession"] = transfer
    save(state)
    native_run = orca("orchestration", "run-use", "--id", state["runId"], "--from", successor,
                      "--environment", "local", "--full")["run"]
    require(native_run["id"] == state["runId"] and native_run["consumer_generation"] == transfer["toGeneration"]
            and current_run(orca) == state["runId"], "Native succession could not be confirmed.")
    return transfer


def reattach(args, orca, state, runtime_id, record, save):
    owner = state["config"]["from"]
    previous = args.previous_runtime_id
    receipts = state.get("runtimeMigrations", [])
    require(not state.get("pendingSuccession") or args.successor, "Resume the pending successor handoff.")
    if state["runtimeId"] == runtime_id and receipts:
        last = receipts[-1]
        same_transfer = args.successor and (
            last.get("toHandle"), last.get("fromHandle"), last.get("fromGeneration"), last.get("itemUid"),
            last["taskId"], last["dispatchId"],
        ) == (args.successor, args.previous_owner, args.previous_generation, args.item_uid,
              args.task_id, args.dispatch_id)
        same_runtime_migration = not args.successor and previous != runtime_id
        if (same_transfer or same_runtime_migration) and (last["fromRuntimeId"], last["toRuntimeId"]) == (previous, runtime_id):
            require_run_owner(orca, state)
            if same_transfer:
                native_run = orca("orchestration", "run-show", "--id", state["runId"],
                                  "--environment", "local", "--full")["run"]
                require(native_run["consumer_generation"] == last["toGeneration"],
                        "Native Run generation changed since the handoff.")
            return last
    require(args.successor or previous != runtime_id, "Expected two distinct runtime IDs.")
    require(state["config"].get("registration") and state["phase"] in ("registered", "dispatched"),
            "Re-attach requires an active, registered bridge Task.")
    require(state["runtimeId"] == previous, "Previous runtime ID does not match the saved attempt.")
    if not args.successor:
        require_run_owner(orca, state)
    dispatch_id, workspace_id = reattach_binding(orca, state, record)
    transfer = {}
    if args.successor:
        transfer = succeed_coordinator(args, orca, state, runtime_id, record, save, dispatch_id, workspace_id)
    require_runtime(orca, runtime_id)
    receipt = {
        "fromRuntimeId": previous, "toRuntimeId": runtime_id, "bead": args.bead,
        "runId": state["runId"], "taskId": state["taskId"], "dispatchId": dispatch_id,
        "attempt": state["attempt"], "revision": state["revision"], "owner": args.successor or owner,
        "worktree": state["worktree"], "assignee": state["claimActor"],
        "recordedAt": datetime.now(timezone.utc).isoformat(), **transfer,
    }
    if transfer:
        receipt["previousBridgeOwner"] = owner
        state["config"]["from"] = args.successor
        state["itemUid"] = args.item_uid
        if dispatch_id:
            state.update(phase="dispatched", dispatchId=dispatch_id)
        del state["pendingSuccession"]
    state.update(runtimeId=runtime_id, runtimeMigrations=[*receipts, receipt])
    return receipt


def settled(orca, state):
    worker = orca(
        "orchestration", "worker-show", "--dispatch", state["dispatchId"], "--environment", "local", "--full"
    )
    dispatch = worker["dispatch"]
    return (
        dispatch["runId"] == state["runId"] and dispatch["taskId"] == state["taskId"]
        and worker["projection"]["outcome"] == "succeeded"
    )


def run(args, queue, lock, db):
    def command(argv, *, cwd=None, env=None):
        response = subprocess.run(
            argv, cwd=cwd, env=env, text=True, capture_output=True, pass_fds=(lock,), timeout=120,
        )
        if response.stderr:
            sys.stderr.write(response.stderr)
        try:
            result = json.loads(response.stdout)
        except json.JSONDecodeError as error:
            raise Refused(f"{' '.join(argv[:3])}: no JSON (exit {response.returncode})") from error
        return response.returncode, result

    def orca(*words):
        # Do not inherit a paired-server route. Never pass --on.
        env = {k: v for k, v in os.environ.items() if k not in ("ORCA_ENVIRONMENT", "ORCA_PAIRING_CODE")}
        code, response = command([os.environ["ORCA_CLI_COMMAND"], *words, "--json"], env=env)
        require(code == 0 and response["ok"], json.dumps(response.get("error") or response.get("result")))
        return response["result"]

    def bd(*words):
        env = {k: v for k, v in os.environ.items() if not k.startswith(("BD_", "BEADS_", "DOLT_"))}
        env["DOLT_ROOT_PATH"] = str(queue / ".beads" / "bridge-dolt-root")
        env["BD_DISABLE_METRICS"] = "1"
        executable = os.environ.get("BEADS_BRIDGE_BD", "bd")
        code, result = command([executable, "--sandbox", *words, "--json"], cwd=queue, env=env)
        require(code == 0, f"bd {words[0]} failed (exit {code}): {json.dumps(result)}")
        return result

    def save(state):
        db.execute("INSERT OR REPLACE INTO beads VALUES (?, ?)", (args.bead, json.dumps(state)))
        db.commit()

    def issue():
        record, = bd("show", args.bead)
        require(record["id"] == args.bead, "Pass the full bead ID.")
        return record

    def claim_owned(record, state):
        return record["status"] == "in_progress" and record.get("assignee") == state["claimActor"]

    row = db.execute("SELECT state FROM beads WHERE id = ?", (args.bead,)).fetchone()
    state = json.loads(row[0]) if row else None
    if args.action == "status":
        require(state is not None, "No local attempt for this bead.")
        return state

    runtime_id = orca("status", "--environment", "local")["runtime"]["runtimeId"]
    require(runtime_id, "Could not identify the native Orca runtime.")
    if args.action == "reattach":
        require(state is not None, "No local attempt for this bead.")
        require((args.attempt, args.revision, args.run_id) == (state["attempt"], state["revision"], state["runId"]),
                "Stale result: attempt, revision or Run does not match.")
        receipt = reattach(args, orca, state, runtime_id, issue(), save)
        save(state)
        return {"event": "runtime_reattached", "receipt": receipt}
    if state:
        require(state.get("runtimeId") == runtime_id, "Native runtime changed or was not recorded. No automatic retry; inspect reattach --help.")
        require(not state.get("pendingSuccession"), "Resume the pending successor handoff before changing state.")
        if state["config"].get("registration"):
            require_run_owner(orca, state)

    if args.action == "track":
        require(state is not None and state["config"].get("registration"), "No externally dispatched Task to track.")
        if state["phase"] == "registered":
            worker = recover_dispatch(orca, state)
            state.update(phase="dispatched", dispatchId=worker["dispatchId"])
            save(state)
            return {**state, "event": "native_dispatch_recovered"}
        require(state["phase"] in ("dispatched", "accepting", "accepted"), "Task is not registered.")
        return {**state, "event": "already_tracked"}

    if args.action in ("start", "register"):
        config = {
            "runId": args.run_id, "from": args.owner, "agent": args.agent, "item": args.item,
            "repo": str(args.repo.resolve(strict=True)), "workspace": str(args.workspace.resolve(strict=True)),
        }
        if args.action == "register":
            config["registration"] = True
        if args.task_id:
            config["nativeTaskId"] = args.task_id
        if state:
            require(config == state["config"], "Start context differs from the recorded attempt.")
            if state["phase"] == "registering":
                state.update(phase="registered", taskId=recover_task(orca, state))
                save(state)
                return {**state, "event": "native_task_recovered"}
            if state["phase"] == "registered":
                return {**state, "event": "already_registered"}
            if state["phase"] == "dispatching":
                worker = recover_dispatch(orca, state)
                state.update(phase="dispatched", dispatchId=worker["dispatchId"], taskId=worker["taskId"])
                save(state)
                return {**state, "event": "native_dispatch_recovered"}
            if state["phase"] in ("dispatched", "accepting", "accepted"):
                return {**state, "event": "already_dispatched"}

        target = placement(orca, Path(config["repo"]), Path(config["workspace"]))
        orca("orchestration", "run-show", "--id", args.run_id, "--environment", "local")
        if args.task_id:
            tasks = orca(
                "orchestration", "task-list", "--ready", "--run", args.run_id, "--environment", "local"
            )["tasks"]
            require(
                any(task["id"] == args.task_id for task in tasks),
                "Native Task is not ready; inspect its Orca gates. No claim or dispatch was attempted.",
            )
        if state is None:
            token = uuid.uuid4().hex
            state = {
                "phase": "claiming", "attempt": token, "revision": 1, "claimActor": f"orca-bridge-{token}",
                "runId": args.run_id, "runtimeId": runtime_id, "bead": args.bead, "config": config, **target,
            }
            save(state)
        require(all(state[key] == value for key, value in target.items()), "Orca placement changed.")
        record = issue()
        event = "reused_existing_claim"
        if state["phase"] == "claiming":
            event = "claimed_attempt_recovered"
            if not claim_owned(record, state):
                event = "started"
                ready = bd("ready", "--limit", "0")
                require(any(row["id"] == args.bead for row in ready), "Bead is not ready or has another owner.")
                bd("update", args.bead, "--claim", "--actor", state["claimActor"])
                record = issue()
            state["phase"] = "claimed"
            save(state)
        require(claim_owned(record, state), "Bead claim no longer belongs to this bridge. No automatic reclaim.")
        task_title = f"Beads {args.bead} {state['attempt']}"
        spec = f"Beads bridge task\n\nBead: {args.bead}; revision: {state['revision']}; attempt: {state['attempt']}\n"
        spec += "\n\n".join(record[key] for key in ("title", "description", "acceptance_criteria") if record.get(key))
        if args.action == "register":
            state.update(phase="registering", taskTitle=task_title)
            save(state)
            created = orca(
                "orchestration", "task-create", "--environment", "local", "--full", "--spec", spec,
                "--task-title", task_title, "--run", state["runId"], "--from", args.owner,
            )
            state.update(phase="registered", taskId=created["task"]["id"])
            save(state)
            return {**state, "event": "registered"}

        task_options = ["--task", args.task_id] if args.task_id else ["--spec", spec, "--task-title", task_title]
        options = ["--item", str(args.item)] if args.item else []
        state.update(phase="dispatching", taskTitle=task_title)
        save(state)
        worker = orca(
            "orchestration", "worker-start", "--environment", "local", *task_options,
            "--worktree", state["worktree"], "--agent", args.agent,
            "--run", state["runId"], "--from", args.owner, *options,
        )
        require(worker["runId"] == state["runId"], "Native start returned a different Run; inspect manually.")
        require(not args.task_id or worker["taskId"] == args.task_id, "Native start returned a different Task.")
        state.update(phase="dispatched", dispatchId=worker["dispatchId"], taskId=worker["taskId"])
        save(state)
        return {**state, "event": event}

    require(state is not None, "No local attempt for this bead.")
    require(
        (args.attempt, args.revision, args.run_id) == (state["attempt"], state["revision"], state["runId"]),
        "Stale result: attempt, revision or Run does not match.",
    )
    if args.action == "supersede":
        require(
            not state["config"].get("nativeTaskId") and not state["config"].get("registration"),
            "Only adapter-started Tasks can be superseded.",
        )
        require(
            state["phase"] == "claimed" or (state["phase"] == "dispatched" and settled(orca, state)),
            "Only a never-dispatched or natively succeeded attempt can be superseded.",
        )
        require(claim_owned(issue(), state), "Bead claim changed.")
        state.update(phase="claimed", attempt=uuid.uuid4().hex, revision=state["revision"] + 1)
        for field in ("dispatchId", "taskId", "taskTitle"):
            state.pop(field, None)
        save(state)
        return state

    require(args.dispatch_id == state.get("dispatchId"), "Stale result: Dispatch does not match.")
    if state["phase"] == "accepted":
        return state
    require(state["phase"] in ("dispatched", "accepting"), "No native Dispatch to accept.")
    require(settled(orca, state), "Native Orca Dispatch has not reported success.")
    record = issue()
    marker = (record.get("metadata") or {}).get("orca_bridge_accepted")
    if not (state["phase"] == "accepting" and record["status"] == "closed" and marker == state["attempt"]):
        require(claim_owned(record, state), "Bead claim changed.")
        state["phase"] = "accepting"
        save(state)
        bd(
            "update", args.bead, "--status", "closed", "--actor", state["claimActor"],
            "--if-assignee", state["claimActor"], "--if-status", "in_progress",
            "--set-metadata", f"orca_bridge_accepted={state['attempt']}",
        )
    state["phase"] = "accepted"
    save(state)
    return state


def main():
    parser = argparse.ArgumentParser(description="Local Beads → Orca bridge; no scheduler or failover.")
    parser.add_argument("--queue", required=True, type=Path)
    actions = parser.add_subparsers(required=True, dest="action")
    for action in ("start", "register", "status", "track", "accept", "supersede", "reattach"):
        sub = actions.add_parser(action)
        sub.add_argument("bead")
        if action not in ("status", "track"):
            sub.add_argument("--run-id", required=True)
        if action in ("start", "register"):
            sub.add_argument("--repo", required=True, type=Path)
            sub.add_argument("--workspace", required=True, type=Path)
            sub.add_argument("--owner", required=True, help="Caller’s Orca session ID")
            sub.set_defaults(agent=None, item=None, task_id=None)
            if action == "start":
                sub.add_argument("--agent", required=True)
                sub.add_argument("--item", type=int, help="Open native Orca item in the calling bot chat")
                sub.add_argument("--task-id", help="Existing ready Orca Task; uses its native spec and gates")
        if action in ("accept", "supersede", "reattach"):
            sub.add_argument("--attempt", required=True)
            sub.add_argument("--revision", required=True, type=int)
        if action == "accept":
            sub.add_argument("--dispatch-id", required=True)
        if action == "reattach":
            sub.add_argument("--previous-runtime-id", required=True)
            sub.add_argument("--successor", help="Exact approved successor's orca_session_id: address")
            sub.add_argument("--previous-owner", help="Native coordinator handle, or recorded owner for a chat without a terminal handle")
            sub.add_argument("--previous-generation", type=int, help="consumer_generation from native run-show --full")
            sub.add_argument("--item-uid", help="Exact native Item UID")
            sub.add_argument("--task-id", help="Exact native Task ID")
            sub.add_argument("--dispatch-id", help="Exact native Dispatch ID; omit only if not yet dispatched")
    args = parser.parse_args()
    if args.action == "reattach":
        binding = (args.previous_owner, args.previous_generation, args.item_uid, args.task_id)
        if args.successor:
            require(all(value is not None for value in binding) and args.previous_generation >= 0,
                    "Succession needs --previous-owner, --previous-generation, --item-uid and --task-id.")
        else:
            require(all(value is None for value in (*binding, args.dispatch_id)),
                    "Successor binding arguments require --successor.")
    os.umask(0o077)
    require(sys.platform in ("darwin", "linux"), "Bridge requires a macOS or Linux execution host.")
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]+", args.bead), "Invalid bead ID.")
    require(getattr(args, "item", None) is None or args.item > 0, "Item must be a positive integer.")
    queue = args.queue.resolve(strict=True)
    directory = queue / ".beads"
    metadata = json.loads((directory / "metadata.json").read_text())
    require(metadata["dolt_mode"] == "embedded", "Pilot requires a local embedded Beads queue.")
    # ponytail: one lock per queue; split only if simultaneous starts become necessary.
    with (directory / "orca-bridge.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        (directory / "bridge-dolt-root").mkdir(exist_ok=True)
        with sqlite3.connect(directory / "orca-bridge.sqlite3") as db:
            db.execute("CREATE TABLE IF NOT EXISTS beads (id TEXT PRIMARY KEY, state TEXT NOT NULL)")
            result = run(args, queue, lock.fileno(), db)
    print(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except (Refused, OSError, KeyError, ValueError, sqlite3.Error, subprocess.TimeoutExpired) as error:
        sys.exit(str(error))
