# No renderer backdrop blur

Search Everything (⌘J), the command palette (⌘⇧P), Quick Open, menus, dialogs and sheets no longer blur the workspace. Dialog scrims still dim it. Floating surfaces use solid theme colors.

[main.css](../../src/renderer/src/assets/main.css) gives menus and dialogs the theme’s popover color. Trust dialogs use their own built-in colors. The desktop’s window material is separate: **Reduce visual effects** still disables window translucency after restart.

In v1.4.289, browser annotation hints and the selection bar moved into separate components. Both stay blur-free and use the upstream floating border token.

In v1.4.312, a renderer CSS rule also suppresses the backdrop filters on newly added surfaces. The native window material still follows **Reduce visual effects**.

After an upstream merge, check renderer overlays for new `backdrop-blur` utilities and `backdrop-filter` rules. Open both palettes, Quick Open, a popover and a sheet over busy content in light and dark mode. The background should stay sharp, and text should stay readable.
