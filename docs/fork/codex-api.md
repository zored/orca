# Codex (API key)

Choose Codex (API key) in the terminal agent picker, or run `orca codex-api`
in an Orca terminal. The agent ID is `codex-api`.

Install Codex on each execution host. In the home directory of the account
that runs Codex, put the key in `$HOME/.config/orca/openai-api-key` on macOS
and Linux, or `%USERPROFILE%\.config\orca\openai-api-key` on Windows.
Restrict the file to that account (mode `600` on macOS and Linux). Paired
servers need an Orca build with this launcher and their own copy of the file.

Every launch reads that file on the execution host and pipes the key to
`codex login --with-api-key`. Codex keeps its API credentials and session
data in a separate `.codex-api` directory in the same home. Replace the
source file to rotate the key. A missing, unreadable or empty key file stops
the launch before Codex starts.

After an upstream merge, check agent detection and startup on macOS, paired
Linux and Windows. Verify the missing-file error and that regular Codex keeps
using its own login.
