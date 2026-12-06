# Beads coordinator succession

Fork-only adapter workflow for a registered Task. [The bridge guide](../../examples/beads-bridge/README.md#change-coordinators-without-creating-a-new-run) gives the command and evidence to collect. This is not automatic failover.

Preserve the checks in [bridge.py](../../examples/beads-bridge/bridge.py): verify the exact successor's workspace, Item UID, Run, Task, Dispatch, claim, attempt and revision; persist one pending handoff per attempt before native `run-use`; confirm the successor's bound Run before changing the saved owner. Orca fences the previous coordinator's Run authority; the bridge also refuses that chat. The receipt records both handles, runtime IDs and consumer generations.

After merging upstream, run `python3 -B -m unittest discover -s examples/beads-bridge -p test_succession.py` and verify one native handoff on a scratch Run with a separate embedded Beads queue. Verify one generation change, unchanged IDs, old-owner refusal and the same receipt on retry. Never use a live project to check recovery.

[Windows setup and smoke](../../examples/beads-bridge/WINDOWS.md) cover Windows-owned projects only. Preserve the local boundary in [bridge_platform.py](../../examples/beads-bridge/bridge_platform.py): Windows successor lookup uses the profile's authenticated named pipe and checks its server PID before sending the token. Task Scheduler refreshes known local Item bindings; it never transfers ownership or mirrors a graph from another host. Run `python3 -B -m unittest discover -s examples/beads-bridge -p test_bridge_platform.py` for the mocked Windows checks.
