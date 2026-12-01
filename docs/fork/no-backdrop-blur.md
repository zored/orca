# No renderer backdrop blur

Status: planned. The local worktree contains uncommitted experiment changes; they are not part of either fork ref in this inventory.

Robbo wanted dialogs, menus and floating surfaces to avoid renderer backdrop blur. Replace blur-bearing classes with solid surface tokens. Keep native window material/translucency, OS reduced-transparency and background video policy separate; **Reduce visual effects** still controls window material.

- Hotspots: [main.css](../../src/renderer/src/assets/main.css), shared popover/select/hover-card primitives and per-surface overlays; [reduce-effects hook](../../src/renderer/src/hooks/theme/use-reduce-visual-effects.ts), appearance theme and [window material](../../src/shared/app-lifecycle/windows/window-material.ts). Keep `settings.appearance.reduceVisualEffects.description` consistent across locales. No planned new IPC.
- When resuming after a merge, search for new `backdrop-blur` and `backdrop-filter` in renderer surfaces; adapt to new upstream primitives. Do not erase native material code to remove CSS blur.
- Planned checks: fixed-viewport CDP screenshots of common overlays plus contrast checks against busy content; compare settings, OS reduced-transparency and restart behavior separately. No fork commit or settled verification.
