# Robbo's Orca fork

Branch `robbo` of [zored/orca](https://github.com/zored/orca), based on upstream tag `v1.4.312`.
See the [fork feature map and merge checklist](docs/fork/README.md).

Every new or changed fork feature must add or update its `docs/fork/` page in the
same commit. Add new pages to the index. If upstream ignores new Markdown under
`docs/`, stage the new page by its exact path with `git add -f`. Keep the
changelog for release notes.

## Run

```sh
R=https://registry.npmjs.org/
env -u LDFLAGS -u CPPFLAGS npm_config_registry=$R npx -y pnpm@12.18.0 install --frozen-lockfile --registry=$R
env -u LDFLAGS -u CPPFLAGS npm_config_registry=$R npx -y pnpm@12.18.0 dev --seed-profile="$HOME/Library/Application Support/orca"
```

- The public registry bypasses the corporate npm mirror from `~/.npmrc`; pnpm 12 needs `--registry`, `npx` needs `npm_config_registry`.
- The shell profile sets `LDFLAGS=-linkmode=internal …`, which breaks the `node-pty` link step.
- Corepack's `pnpm` shim cannot unpack pnpm 12, hence `npx`.

The dev instance runs next to the regular Orca with its own data in
`~/Library/Application Support/orca-dev`. `--seed-profile` copies projects, workspaces,
settings and SSH targets from the regular install once, while the dev profile is empty.
Terminal sessions, automations and chat history stay in the regular install.

## Builds from GitHub

Build the tip of `robbo`:

```sh
gh workflow run robbo-mac-build.yml -R zored/orca --ref robbo
```

Download `robbo-macos-arm64`, `robbo-windows-x64`, or `robbo-server-linux-x64` from the
[workflow run](https://github.com/zored/orca/actions/workflows/robbo-mac-build.yml).
A push of a `v*-robbo.*` tag publishes the same files in [Releases](https://github.com/zored/orca/releases).
See the [release workflow notes](docs/fork/release-workflow.md) for Windows installation and
[macOS signing and permission migration](docs/fork/release-workflow.md#macos-signing).

Copy `Orca.app` from the DMG or ZIP to Applications. If you already have official Orca there, use
`~/Applications` for the fork and run the command against that copy instead. The build has no
Developer ID signature or notarization. For a download you trust, clear macOS quarantine:

```sh
xattr -dr com.apple.quarantine /Applications/Orca.app
```

Desktop auto-update is off in these packages. Install the next fork release manually.

## Versions

Tags `v<upstream>-robbo.<n>` mark fork builds that were run somewhere, so a server or desktop
can be traced back to its commit. `package.json` keeps the upstream version, and orcad builds are
named by content hash (`0.1.0+<hash>`), so the tag is the only link between the two.

| Tag                | Commit        | orcad build                              | Where it runs                                                                         |
| ------------------ | ------------- | ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `v1.4.272-robbo.1` | `c93d142d0ad` | `0.1.0+be1818aabe72` (linux-arm64-glibc) | SSH host `kaleidoscope-ide` (active since 2026-11-26, rollback: `0.1.0+fe3ef7f521bd`) |

### Local build: `v1.4.277-robbo.1`

Source: `4c1d5790ae1c`. Verified locally on macOS arm64; not deployed to SSH.
The build omits the optional `orcad` deployment template.

The existing `~/Applications/Robbo Orca.app` launcher already points to the `robbo` worktree,
where the build was refreshed. The running user app was not restarted.

## Changelog

- [Hide commands](docs/fork/hide-commands.md) lets you hide live tool calls in one desktop chat or set a default in Chat UI.
- [Home Chat replacement](docs/fork/bot-chats.md#home-chat-rotation) runs in the background and keeps the tab you switched to.
- [Bot provider settings](docs/fork/bot-provider.md) lets you switch a bot’s agent from its settings or the CLI.
- [Bot navigation shortcuts](docs/fork/bot-navigation.md) select the first ten bots on macOS from any section, including Projects.
- [Agent Tree](docs/fork/agent-tree.md) toggles from the keyboard and opens with the Last hour filter.
- [OpenCode with OpenAI](docs/fork/opencode-openai-api.md) adds a macOS API-key lane for native chats and workers.

### `v1.4.312` upstream merge

- Tabs, workspaces, projects and bots can move into their own windows. The main window still hosts the fork's Inbox.
- Usage can switch hosts from its popover. The fork keeps its meters, reset countdowns and pace comparison.
- Upstream Agent Session History now searches indexed titles. The fork keeps exact UUID lookup and emoji-only titles.
- The phone's Default agent view card replaces the fork's Chat/TUI toggle. The TLDR setting stays under chat text appearance.

### `v1.4.304` upstream merge

- Bot Settings and `orca bot set` support per-bot model and effort. Native chats can switch agents.
- The desktop composer uses upstream live Markdown and retains the fork formatting shortcuts.

### `v1.4.283-robbo.1`

- Activity Inbox is available from the sidebar as well as the full page. A global shortcut focuses
  Inbox and returns to your previous view; working threads are hidden by default.
- Desktop chat can hide streaming answer text until it completes while keeping tool progress
  visible. Find reveals matches inside folded transcript content.
- The chat composer supports keyboard formatting shortcuts; desktop overlays no longer blur
  the background.

### `v1.4.282-robbo.1`

- Settings → Notifications mutes coordinator-launched workers by default, including phone pushes
  and unread badges. Choose **Notify for this worker** in a worker chat’s tab menu to make an
  exception for its current dispatch.
- Desktop chat formats Markdown as you type. This backports [stablyai/orca#47719](https://github.com/stablyai/orca/pull/47719);
  drop the fork patch once a stable release includes the upstream change. The native mobile
  composer is unchanged.

### `v1.4.277-robbo.5`

- Activity: switch to Inbox to triage agent threads across workspaces, with unread filters and
  a TLDR preview when the agent provides one.
- Mobile: successful turn-completion pushes show the agent's TLDR when available.
- Releases include a Linux x64 server with bundled Node.
- Activity: Option+Up/Down moves through visible threads in the sidebar and full-page view,
  even when the next row needs to scroll into view. Chat inputs, terminals and dialogs keep their keys.
- Agent Session History: find indexed chats by exact UUID or title, including emoji-only titles,
  alongside message matches. Checked against the existing local index and with fixtures covering
  workspace and agent filters, path and repo operators, retention, and paging.

### Local build `v1.4.277-robbo.1`

- Rebased the fork on upstream stable `v1.4.277`.
- Added the commands-only palette (`Cmd+Shift+P` on macOS), with configurable Reveal Current,
  Activity and chat model/effort shortcuts. Bot-scoped search follows the current query,
  and the palette only offers worktree history directions that are available.
- Added keyboard focus and group folding in Activity. Search Everything opens without animation.
  Usage shows reset times and a separate Claude Fable segment, without the thin pace marker.
- Kept optional TLDR-first replies on desktop and mobile, plugin-contributed agent presets,
  and the bot panel.
- Mobile: kept the optional Larger list rows setting. Native iOS was not verified live.

## Remote orcad from the fork

An SSH host runs its own orcad, deployed by the desktop from `orcad-template`. A dev desktop
has none, so Update fails with `The packaged orcad deployment template is missing`. Plugin
host code (agent presets) runs inside that orcad, so a remote host needs the fork's build too.

Build the template for one target on a Mac:

```sh
pnpm build:mobile-web
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
  config/scripts/orcad-distribution/template/build-orcad-template.mjs --targets linux-arm64-glibc
ln -s /Applications/Orca.app/Contents/Resources/ripgrep out/ripgrep
```

- The node-pty prebuild for a Linux slot can only be built on that platform. The fork changes no
  native code, so `out/orcad-prebuilds/linux-arm64-glibc` is seeded from the released Orca.app
  (`targets/linux-arm64-glibc`: `pty.node`, `journal-file-lock`, `bin/orca-provider-exec` →
  `provider-exec/`) with a hand-written `manifest.json` (schema 2, N-API 8).
- The materializer reads ripgrep from `dirname(out/orcad-template)/ripgrep`, hence the symlink.

Deploy from the running dev desktop:

```sh
orca environment update --environment <host> --force
```

- `--force` is needed because the host was last run by a release with a higher version than
  the fork's `package.json` (`host-newer`).
- `orcad_update_daemon_protocol_unverifiable` means the desktop can't read the host's terminal
  census, usually after `orcad_identity_mismatch` (the host's server was reinstalled after
  pairing). Fix the pairing first: `orca environment forget --environment <host> --yes`, then
  Connect on the SSH host, then update.

## Features

[Bot chats](docs/fork/bot-chats.md) use the bot defaults from the + menu. `⌘⌥⇧B`
opens the model picker and `⌘⌥⇧H` opens Home replacement. Both offer ten model presets.
Homes save memory and a journal handoff before replacement. Homes with at least 200,000
context tokens rotate after a configurable idle period.
`orca bot set --bot king --home-inherit` restores the existing Home's link to the bot's
defaults from the next turn.

[Bot navigation](docs/fork/bot-navigation.md) follows sidebar order. On macOS, `⌘1–9` selects the first nine bots and `⌘0` selects the tenth.
`⌘⌥Y` finds a Needs you card. Use `⌘⌥↑/↓` to move between cards and add Shift to change status.

[Legacy Codex (API key)](docs/fork/codex-api.md) covers retained history after launcher removal.

[Project rules](docs/fork/project-instructions.md) covers rules file settings on the project host.

[Worker context profiles](docs/fork/worker-context.md) covers compact briefs and the offline comparison.

### Agent presets in the new-tab menu

A plugin can put its own group of agent presets at the top of the `+` new-tab menu, above Claude,
Codex and the other built-in agents. Each row shows the preset's icon, title and shortcut hint.

Choosing a preset:

- the active tab is an empty chat of the same agent: its model and effort switch in place, as if
  picked in the chat's model menu;
- otherwise Orca starts the agent with that model and effort, as a chat or a terminal, whichever
  the agent's row would open.

Plugin API (host API 1.11, desktop only, kept until restart or until the plugin is disabled):

```ts
await orca.host.call('agentPresets.set', {
  group: 'profiles',
  title: 'Agent profiles', // optional when the manifest declares the group
  items: [
    {
      id: 'opus',
      title: 'Opus deep',
      agent: 'claude',
      model: 'opus',
      effort: 'high',
      icon: 'avatars/claude.png',
      keybinding: '⌘⌥1'
    }
  ]
})
```

- `items` replaces the whole group, in menu order; an empty list hides it. At most 32 presets, 4 groups.
- `icon` is a PNG or WebP inside the plugin folder, up to 256 KB; `keybinding` is display text only.
- A preset whose agent this workspace can't start shows disabled.
- `contributes.agentPresets: [{ "id", "title" }]` in the manifest is optional: it keeps the worker
  running from startup and lists the group on the plugin page. Older Orca refuses that manifest key,
  so a plugin that must keep loading there passes `title` instead and checks
  `orca.host.has('agentPresets.set')`.

### Model and effort shortcuts in chats

In a native chat, `⌘⌥.` / `⌘⌥,` switch to the next / previous model and `⌘⌥=` / `⌘⌥-` raise /
lower reasoning effort (Ctrl+Alt on Linux and Windows). They act on the focused chat only, go
through the model picker's own path (pending state, error toasts, Claude's switch confirmation),
stop at the ends of the list and skip effort levels the model doesn't support. Rebind them in
Settings → Shortcuts → Chat.
