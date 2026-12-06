# Instant Search Everything

Robbo wanted ⌘J to show Search Everything without waiting for an entrance animation. The palette surface skips opening animations on both the modal content and backdrop. Closing and the standard dialog surface retain their transitions.

- [Command dialog](../../src/renderer/src/components/ui/command.tsx) uses `surface === 'palette'`; [DialogOverlay](../../src/renderer/src/components/ui/dialog.tsx) accepts `animateOpen`. No new setting, i18n key or IPC for motion.
- Reapply the opening-only behavior where upstream currently owns the palette and backdrop. Do not remove transitions from shared dialogs or change search results/ranking to fix perceived latency.
- In v1.4.291, the input and loading skeleton appear without a modal or backdrop entrance animation. The results list can still resize as results arrive.
- Check ⌘J opening at a fixed viewport, close and reopen, then open a normal dialog to confirm its animation is unchanged. No dedicated animation test.

Commit: `ac793118cf1`; stable carry-forward `90fd9222386`. See also [command palette](command-palette.md).
