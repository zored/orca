import copy
import os
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from bridge import Refused, reattach, require_run_owner


class SuccessionTest(unittest.TestCase):
    def setUp(self):
        self.args = SimpleNamespace(
            bead="test-1", previous_runtime_id="before", successor="orca_session_id:new",
            previous_owner="structworker_failed", previous_generation=2, item_uid="item_a",
            task_id="task_a", dispatch_id="ctx_a",
        )
        self.state = {
            "config": {"from": "orca_session_id:old", "registration": True, "repo": "/tmp", "workspace": "/tmp"},
            "runtimeId": "before", "phase": "dispatched", "runId": "run_a", "taskId": "task_a",
            "taskTitle": "Beads test-1 attempt_a", "attempt": "attempt_a", "revision": 1,
            "claimActor": "claim_a", "dispatchId": "ctx_a", "projectId": "project_a",
            "hostId": "host_a", "worktree": "workspace_a",
        }
        self.record = {"id": "test-1", "status": "in_progress", "assignee": "claim_a"}
        self.run = {
            "id": "run_a", "legacy": 0, "consumer_generation": 2, "coordinator_handle": "structworker_failed",
        }
        self.owner = None
        self.binds = 0
        self.reply_lost = False
        self.workspace = "worktree_a"
        self.item_link = "ctx_a"
        self.saved = None
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, {"ORCA_AGENT_SESSION_ID": "new"}, clear=True).start()
        patch("bridge.placement", return_value={
            "projectId": "project_a", "hostId": "host_a", "worktree": "workspace_a",
        }).start()
        self.lookup = patch("bridge.successor_workspace", side_effect=lambda *_: self.workspace).start()

    def orca(self, area, command, *flags):
        if area == "status":
            return {"runtime": {"runtimeId": "after"}}
        match (area, command):
            case ("orchestration", "task-list"):
                return {"tasks": [{"id": "task_a", "run_id": "run_a", "task_title": "Beads test-1 attempt_a"}]}
            case ("orchestration", "worker-list"):
                return {"workers": [{"dispatchId": "ctx_a", "taskId": "task_a"}]}
            case ("orchestration", "worker-show"):
                return {"dispatch": {"id": "ctx_a", "runId": "run_a", "taskId": "task_a"},
                        "projection": {"workspace": {"id": "worktree_a"}}}
            case ("worktree", "show"):
                return {"worktree": {"id": "worktree_a"}}
            case ("bot", "item"):
                return {"item": {"uid": "item_a", "links": [{"kind": "dispatch", "ref": self.item_link}]}}
            case ("orchestration", "run-show"):
                return {"run": self.run.copy()}
            case ("orchestration", "run-current"):
                return {"runId": "run_a" if self.owner == os.environ["ORCA_AGENT_SESSION_ID"] else None}
            case ("orchestration", "run-use"):
                assert self.saved["pendingSuccession"]["toHandle"] == "orca_session_id:new"
                self.binds += 1
                self.owner = "new"
                self.run.update(consumer_generation=3, coordinator_handle=None)
                if self.reply_lost:
                    raise Refused("lost reply")
                return {"run": self.run.copy()}
            case _:
                self.fail((area, command, *flags))

    def save(self, state):
        self.saved = copy.deepcopy(state)

    def transfer(self):
        return reattach(self.args, self.orca, self.state, "after", self.record, self.save)

    def test_retry_after_native_success_with_lost_reply(self):
        self.reply_lost = True
        with self.assertRaisesRegex(Refused, "lost reply"):
            self.transfer()
        self.state = self.saved
        receipt = self.transfer()
        self.assertEqual(self.transfer(), receipt)
        self.assertEqual(self.binds, 1)
        self.lookup.assert_called_with("orca_session_id:new", "after")
        self.assertEqual(self.state["config"]["from"], "orca_session_id:new")
        self.assertEqual(
            (receipt["fromHandle"], receipt["toHandle"], receipt["fromRuntimeId"], receipt["toRuntimeId"],
             receipt["runId"], receipt["taskId"], receipt["dispatchId"], receipt["attempt"], receipt["revision"]),
            ("structworker_failed", "orca_session_id:new", "before", "after",
             "run_a", "task_a", "ctx_a", "attempt_a", 1),
        )
        with patch.dict(os.environ, {"ORCA_AGENT_SESSION_ID": "old"}):
            with self.assertRaisesRegex(Refused, "recorded coordinator"):
                require_run_owner(self.orca, self.state)

    def test_refuses_mismatches_before_binding(self):
        for field, bad_value, reason in (
            ("workspace", "wrong", "registered workspace"),
            ("item_link", "ctx_other", "verified Item binding"),
        ):
            with self.subTest(field=field), patch.object(self, field, bad_value):
                with self.assertRaisesRegex(Refused, reason):
                    self.transfer()
        self.run["consumer_generation"] = 4
        with self.assertRaisesRegex(Refused, "generation changed"):
            self.transfer()
        self.assertEqual(self.binds, 0)
        self.assertIsNone(self.saved)

    def test_unapproved_caller_does_not_lookup_or_bind(self):
        with patch.dict(os.environ, {"ORCA_AGENT_SESSION_ID": "stranger"}):
            with self.assertRaisesRegex(Refused, "exact approved successor"):
                self.transfer()
        self.lookup.assert_not_called()
        self.assertEqual(self.binds, 0)


if __name__ == "__main__":
    unittest.main()
