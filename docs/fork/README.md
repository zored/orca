# Robbo fork feature map

Use this map when merging a new [stablyai/orca](https://github.com/stablyai/orca) stable tag. [FORK.md](../../FORK.md) is the runbook and changelog. Each feature page records behavior to preserve, where the fork hooks in, and what to check after a merge.

| Area                   | Feature                                                                                                                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status bar             | [Usage bars](usage-bars.md)                                                                                                                                                                               |
| Native chat            | [TLDR-first replies](tldr-fold.md), [completion-only replies](complete-replies.md), [live activity folding](live-activity-fold.md), [Hide commands](hide-commands.md), [Find reveal](find-reveal.md)      |
| Composer and controls  | [Live Markdown](live-markdown-composer.md), [model/effort shortcuts](chat-model-shortcuts.md), [plugin presets](agent-presets.md)                                                                         |
| Activity and attention | [Inbox](activity-inbox.md), [hide working](inbox-hide-working.md), [regular Activity navigation](activity-navigation.md), [worker mute](worker-mute.md), [mobile TLDR notifications](mobile-tldr-push.md) |
| Search                 | [Instant ⌘J](instant-search.md), [commands-only palette](command-palette.md), [session title and UUID](history-search.md)                                                                                 |
| Mobile                 | [Larger list rows](larger-list-rows.md), [iOS dev client](ios-dev-client.md)                                                                                                                              |
| Distribution           | [Fork release workflow](release-workflow.md), [headless orcad/PL](headless-pl.md)                                                                                                                         |
| Appearance             | [No backdrop blur](no-backdrop-blur.md)                                                                                                                                                                   |

[Legacy Codex (API key)](codex-api.md) covers retained history after launcher removal.

[OpenCode with OpenAI](opencode-openai-api.md) covers the macOS Keychain relay and native Chat workers.

[Bot provider settings](bot-provider.md) covers agent switches and which chats inherit them.

[Bot navigation shortcuts](bot-navigation.md) covers the Bots and Projects keyboard routing.

[Bot chats](bot-chats.md) covers quick launch, Home replacement and headless close.

[Project rules](project-instructions.md) covers setting a project rules file on its host.

[Worker context profiles](worker-context.md) covers compact briefs and the offline comparison.

[Agent Tree](agent-tree.md) covers the live workspace and session view opened from Inbox.

[Nested Source Control](nested-source-control.md) covers unregistered checkouts in folder workspaces.

[Beads coordinator succession](beads-coordinator-succession.md) covers handoff of an existing native Run.

[Paired worker reports](paired-worker-reports.md) covers retries when a report pull stalls.

Clone recovery checks the saved folder's repository-local Git config. Global Git
settings do not count as proof that a clone finished.

## Inventory baseline

Read-only snapshot on 2026-12-01: local `robbo` at `1e4b2adb817` carries upstream stable `v1.4.282` via `90fd9222386`; the local tracking ref `fork/robbo` at `fe17fd5cced` already merges `v1.4.283`. Neither ref was changed or fetched to build the inventory. Match features to patch content, not the repeated `robbo` subject.

```sh
git log --format='%h %s%n%b' --no-merges origin/main..robbo
git log --format='%h %s%n%b' --no-merges origin/main..fork/robbo
git diff --stat v1.4.282..robbo
git diff --stat v1.4.283..fork/robbo
git log --left-right --cherry-mark --oneline robbo...fork/robbo
```

The first two ranges include upstream stable/release-only commits and earlier versions of replayed fork changes. The matching stable-tag tree diffs are better evidence of current features. The branch comparison also includes upstream ancestry: the eight local-only commits in this snapshot add sidebar Inbox, focus and triage refinements, completion-only replies, composer shortcuts and scoped Find reveal. A stable tag, a remote-tracking ref and a published `-robbo.*` build are different things.

Inventory inputs: both refs, [FORK.md changelog](../../FORK.md#changelog), the local `.agents/skills/robbo-orca/SKILL.md` launcher guide, and scoped diffs for the two planned features. Staged `examples/beads-bridge/` work is not in either audited commit tree.

## Merge upstream checklist

1. Confirm remotes: `origin` is upstream; `fork` is `zored/orca`. Identify the exact stable tag, local/fork divergence, and the checkout holding `robbo`. Protect the working tree and index; use a clean integration checkout if another worktree holds unfinished changes.
2. Compare both fork refs against their matching upstream bases. Identify local-only improvements, upstream equivalents, and previous merge decisions. Keep normal merge history; do not force-push, rewrite fork tags, or deploy as part of a sync.
3. Merge the selected upstream stable tag. Keep upstream release-cut workflow and package version; retain the separate fork jobs and bundle identity. Resolve status-bar, plugin IPC and generated bundles using the [Usage](usage-bars.md), [presets](agent-presets.md) and [release](release-workflow.md) pages. The last published merge, `fe17fd5cced`, also needed the Inbox status-removal adapter.
4. Carry forward settings defaults, persistence and i18n alongside UI; preserve optional wire fields for old hosts and host identity for remote actions. Prefer upstream implementations once they meet the documented behavior. Keep the live-Markdown backport only as long as the selected base needs it.
5. Run the changed gate against the new stable base. Use each affected page's focused checks: both Activity entry points, local and remote settings/notification routing, native versus web mobile preferences, and fixed-viewport renderer checks for layout, keyboard and disclosure. Do not call a phone push, native iOS install or PL rollout verified without checking it on that target.
6. Update the relevant feature page in the **same commit** as any new or changed fork feature. Note whether it is incorporated upstream, fork-only, local-only or planned; record changed seams and verification. Update the index for new pages and the [FORK.md changelog](../../FORK.md#changelog) for releases.
