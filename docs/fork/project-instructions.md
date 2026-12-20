# Project rules file

Open a project's settings on its owning host and set **Project rules → Rules file path**.
Use a path relative to the primary project repository or folder. Save an empty field
to clear it.

```sh
orca project instructions set --project <name-or-id> --path AGENTS.md
orca project instructions set --project <name-or-id> --clear
```

Add `--environment <id>` to update a paired Orca server. The selected host checks that
the file is non-empty, fits in 32 KiB, and resolves inside the primary project root.
The command changes the path on that host and preserves the rest of the project
configuration. It uses a dedicated settings RPC, with the general project-update
permission unchanged.

Bot sessions bound to the project use the existing project instructions reader.
Worker starts include the selected project's rules in both brief profiles. On Windows,
the dispatch stores the rules text with the brief so the first retrieval reads what the
worker was started with. A configured file that a worker's host cannot read refuses the
start rather than dropping the rules.

After a merge, save and clear a path on a scratch project, reject a path outside its
root, then check that a worker's brief includes the selected file.
