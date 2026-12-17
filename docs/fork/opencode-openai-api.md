# OpenCode with the OpenAI API

This macOS option uses the existing OpenCode Chat harness and the official OpenAI Responses API. OpenCode 1.19.6 is the verified CLI version. An existing installation in `~/.opencode/bin/opencode` works with Orca. To provision another Mac through home, use `npm install -g opencode-ai@1.19.6`.

Save the project API key as the Keychain entry for service api and account openai. The shared keyring command is `keyring set api openai`. For the native macOS command, keep `-w` last so macOS prompts for the value.

```sh
security add-generic-password -U -a 'openai' -s 'api' -w
```

In the active Orca data directory (normally `~/Library/Application Support/orca`), create `opencode-openai-api.json`. Set its `model` field to a verified `openai/<model-id>` from your OpenAI project's model list, such as `{"model":"openai/gpt-6.2-sol"}`. Start a fresh OpenCode Chat after changing the file. For a worker, choose Chat as the OpenCode launch surface or use a coordinator that launches Chat workers.

```sh
orca orchestration worker-start --agent opencode --worktree current --model 'openai/<model-id>' --effort medium --spec 'Task description'
```

Suggested profiles, with model IDs verified against the OpenAI project. Prices are standard USD per million input, cached-input, and output tokens. [OpenAI pricing](https://openai.com/api/pricing/)

| Profile  | OpenCode model         | Effort | Input | Cached input | Output |
| -------- | ---------------------- | ------ | ----: | -----------: | -----: |
| Fast     | `openai/gpt-6.1-terra` | low    | $1.00 |        $0.05 |  $5.00 |
| Balanced | `openai/gpt-6.2-sol`   | medium | $2.00 |        $0.10 | $10.00 |
| Powerful | `openai/gpt-6.2-astra` | high   | $8.00 |        $0.40 | $40.00 |

The OpenCode picker uses the intersection of the API project's current model list and OpenCode's model catalog.

Available effort values depend on the selected model. Chat workers can also take explicit model and effort with a new child or top-level worktree on the local host. OpenCode still owns the conversation and its token and estimated-cost records. Orca reads these through the existing OpenCode usage scanner from the separate `opencode-orca-openai.db`.

Since v1.4.312, a follow-up that reopens a terminal drops inherited OpenCode model and effort with a warning. A fresh Chat worker can still apply both.

For each Chat process, Orca reads Keychain at launch and passes the secret over an anonymous pipe to a separate helper. The helper binds a random port on `127.0.0.1`, authenticates requests with a disposable per-launch token and forwards the model-list and inference routes to `https://api.openai.com/v1`. It supplies the Keychain credential upstream and does not log bodies or authorization headers. OpenCode and its Bash tools receive the disposable token. The token permits inference against the configured OpenAI project for the process lifetime. Orca closes the relay when the provider process exits, including when Orca shuts down. A resumed chat starts a new relay.

Remove the settings file and open a new Chat to return to the regular OpenCode provider configuration. The API-key conversation store is separate. Keep the settings file present when resuming one of those conversations.

After upstream merges, check `acp-structured-spawn.ts`, the OpenCode relay test, and worker model and effort validation. The local test runs an OpenCode Bash tool against a mock HTTP endpoint and checks the transcript and persisted files for a dummy credential. No OpenAI charges are incurred by that test.
