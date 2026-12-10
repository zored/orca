# Live Markdown composer

Robbo wanted formatted Markdown while writing, with Markdown syntax still editable and drafts/sent text still plain Markdown. Desktop’s TipTap composer uses upstream's [live Markdown editor](https://github.com/stablyai/orca/pull/57206) since v1.4.304. Its decorations keep drafts and sent text in plain Markdown. The native mobile composer is unchanged.

- [Upstream decoration](../../src/renderer/src/components/native-chat/composer/editor/markdown/native-chat-composer-markdown.ts) uses the [fork keyboard bindings](../../src/renderer/src/components/native-chat/composer/editor/markdown/native-chat-composer-markdown-shortcuts.ts). Preserve the upstream Appearance setting, code language picker and undo grouping.
- `Mod+B` bold, `Mod+I` italic, `Mod+E` or `Mod+Alt+E` inline code, `Mod+Shift+7/8` ordered/bullet list. The focused chat editor owns bold; preserve the Dictation shortcut outside text editors and native menu/window routing for those contexts.
- Checks: `native-chat-composer-markdown-syntax.test.ts`, `native-chat-composer-markdown-state.test.ts` and `native-chat-composer-markdown-shortcuts.test.ts`. Compare the raw draft before and after sending or reloading, and try the composer shortcuts and Dictation.

Commits: `41d8111674f`, `266127c194e`, `541d65e1ccb`; local shortcuts `034b15dd4a2`, `d628df9972c`.
