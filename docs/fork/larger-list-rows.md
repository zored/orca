# Larger list rows

Robbo wanted mobile agent and workspace rows easier to tap. Settings → Appearance → **Larger list rows** changes row geometry without changing text size or default density. Native mobile and mobile web use the same preference contract.

- [Preference hook](../../mobile/src/agents/larger-list-rows-preference.ts) persists `orca:largerListRows`; keep it on the [mobile web page-storage allowlists](../../mobile/src/mobile-web-shell/page-storage/page-storage-keys.ts). Labels: `settings.appearance.largerListRows` and `settings.appearance.largerListRowsSaveFailed`.
- Keep [agent list rows](../../mobile/src/agents/MobileAgentListRows.tsx), [workspace lineage](../../mobile/src/worktree/agent-lineage/presentation/WorktreeAgentRow.tsx) and [workspace rows](../../mobile/src/worktree/row-presentation/WorktreeListRow.tsx) in sync if upstream splits the lists again. No new desktop settings or IPC.
- Checks: `larger-list-rows-preference.test.tsx`; toggle and reload Appearance on native and web, then compare tap targets on both lists. A mobile-web screenshot does not verify a native iOS binary.

Commit: `3511d2f202e` (earlier fork replay `8d798efe6af`).
