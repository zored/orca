# Worker context profiles

`orca orchestration worker-start --context-profile compact …` uses a shorter Orca brief.
Leave the flag out or use `--context-profile full` for the full brief. Choose Compact
for a short, bounded task. Both profiles carry the task, acceptance criteria, project
rules, worker identity, and mandatory operating constraints. They use the same launch
permissions and orchestration access checks. The compact brief points to
`orca orchestration --help` and `orca skills get orchestration` when more detail is needed.
Paired servers have to advertise compact brief support.

## Offline comparison

Rendered the same 20 briefs with `buildDispatchPreamble` using both profiles. The
cases cycle through chat, native Windows terminal, Antigravity terminal, paired
chat and local terminal. The fixture varied unread mail and helper eligibility.
All 20 kept the exact task and criteria, project rules, launch identity, and
completion and escalation addresses. The omitted profile matched Full in all 20.
Compact reduced the total from **76,263 to 54,615 UTF-8 bytes**, a **28.4%** reduction.
The comparison covered prompt content and size using local rendering, with zero
provider calls.

| Task and acceptance criterion                                                             | Full bytes | Compact bytes |
| ----------------------------------------------------------------------------------------- | ---------: | ------------: |
| Read an error log. Name the first failing operation and its line.                         |       4110 |          2679 |
| Check a config field. Give the declared default and cite its definition.                  |       3658 |          2899 |
| Review a small diff. Report regressions by file and line.                                 |       4213 |          2836 |
| Rename a command help label. Keep accepted command aliases unchanged.                     |       3436 |          2659 |
| Run one unit test file. Report the command, exit code and test count.                     |       4014 |          2637 |
| Inspect a worker receipt. State whether delivery was observed.                            |       3330 |          2553 |
| Check an empty list. Verify keyboard navigation has no destination.                       |       4340 |          2963 |
| Verify a model selection fixture. Record the provider, model and effort payload.          |       3551 |          2792 |
| Audit a sidebar shortcut. Check both folded and expanded states.                          |       4096 |          2665 |
| Review a portable path. List the supported separators and root rules.                     |       3336 |          2577 |
| Read a CI job summary. Identify the first failed check.                                   |       4049 |          2618 |
| Validate a JSON fixture. Describe the first schema error if any.                          |       3655 |          2896 |
| Inspect a session record. Show whether it inherits the bot settings.                      |       4231 |          2854 |
| Check stale worker state. Distinguish an exited process from an unknown process.          |       3396 |          2619 |
| Check a project settings footer. Verify Save disables during the pending write.           |       4029 |          2652 |
| Verify a permission setting. Record the persisted setting after a round trip.             |       3406 |          2629 |
| Read a remote pairing fixture. Identify the intended host and workspace.                  |       4348 |          2971 |
| Check a missing project document. Report the error and verify stored config is unchanged. |       3565 |          2806 |
| Read a markdown section. Cite the section heading and the required action.                |       4167 |          2736 |
| Compare two task briefs. Report the exact task text and byte counts.                      |       3333 |          2574 |
