# Commands-only palette

Robbo wanted a keyboard entry point for Orca commands independent of Search Everything. Default `Mod+Shift+P` opens a commands-only palette. Reveal Current in Sidebar and Toggle Activity in Sidebar are rebindable and have no default key. Bot-scoped search follows the current query; worktree history offers only directions currently available.

- [Worktree jump palette](../../src/renderer/src/components/worktree-jump/) has the commands mode, item ranking and bot-query controller. [Shared bindings](../../src/shared/keybindings/definitions-core-4.ts) define `worktree.commands`, `sidebar.revealCurrent` and `sidebar.activity.toggle`. Match main-window/browser-guest shortcut policy, preload `ui:toggleWorktreePalette` (`commandsOnly`), app-command registry and renderer handlers. Localized commands copy lives under `worktreeJumpPalette.commands.*`; the Shortcuts pane uses the title map in `keybinding-title-copy.ts`.
- Merge with upstream's current command registry and palette routing, including scope and default-yield policy. Keep the commands-only mode distinct from ⌘J's results, and do not offer a history action that cannot run.
- In v1.4.291, only Search Everything shows the loading skeleton and animates results height. Commands mode keeps its own prompt and omits search filters and loading feedback.
- Since v1.4.312, the shared shortcut handler forwards commands-only mode in secondary windows as well. Fork bindings live in [definitions-robbo.ts](../../src/shared/keybindings/definitions-robbo.ts).
- Checks: `worktree-jump-palette-command-items.test.ts`, `worktree-jump-palette-bot-query.test.ts`, `window-shortcut-policy-command-palette.test.ts` and `app-command-handlers.rail-page.test.ts`. Try from a terminal, chat, and embedded browser, with empty and populated history.

Commits: `ac793118cf1`, `4c1d5790ae1`, `90fd9222386`.
