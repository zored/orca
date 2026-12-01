# Live Markdown composer

Robbo wanted formatted Markdown while writing, with Markdown syntax still editable and drafts/sent text still plain Markdown. Desktop's TipTap composer styles syntax with decorations. The native mobile composer is unchanged.

- [Composer editor](../../src/renderer/src/components/native-chat/composer/editor/) contains `native-chat-composer-markdown-styling.ts`, `native-chat-composer-markdown-syntax.ts`, the CSS and the prompt extension owner. No persistent preference, locale key or IPC for decoration.
- `Mod+B` bold, `Mod+I` italic, `Mod+E` or `Mod+Alt+E` inline code, `Mod+Shift+7/8` ordered/bullet list. The focused chat editor owns bold; preserve the Dictation shortcut outside text editors and native menu/window routing for those contexts.
- The decoration is a backport of [upstream #47719](https://github.com/stablyai/orca/pull/47719). When a stable base ships it, use upstream's styling and remove the duplicate backport. Carry the fork shortcuts and editor-focus precedence if upstream does not provide them.
- Checks: `native-chat-composer-markdown-syntax.test.ts`, `native-chat-composer-markdown-shortcuts.test.ts` and the composer fixture. Compare raw draft payload before/after send or reload; verify the real keyboard in a composer and Dictation outside it.

Commits: `41d8111674f`, `266127c194e`, `541d65e1ccb`; local shortcuts `034b15dd4a2`, `d628df9972c`.
