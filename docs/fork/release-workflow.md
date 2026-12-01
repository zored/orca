# Fork release workflow

Robbo wanted installable and traceable fork builds without upstream release credentials or automatic replacement by official Orca. [GitHub Actions](../../.github/workflows/robbo-mac-build.yml) builds artifacts on demand and publishes DMG/ZIP and the [headless Linux x64 archive](headless-pl.md) for `v*-robbo.*` tags. The macOS app is ad-hoc signed, not notarized. Its bundle ID is `dev.robbo.orca`; update by installing a newer fork release.

- [Builder config](../../config/robbo-mac-builder.config.cjs) sets fork package identity and filenames. CI sets `ORCA_LOCAL_BUILD_VERSION` from the tag (or a workflow-run suffix for dispatch), validates the packaged version and bundle ID, and waits for both build jobs before publishing. Keep the upstream `package.json` version; the tag and server commit file record lineage.
- Updater lifecycle in `src/main/updater/lifecycle/` checks fork packaging before automatic and menu-driven checks. No new IPC or preference. Keep the packaged-fork guard through any upstream updater restructure.
- Keep upstream `.github/workflows/release-cut.yml` and release metadata upstream-owned; carry the separate robbo workflow, config and updater guard. When packaging paths change, verify actual DMG/ZIP names and Linux archive, checksum and commit, and install to an isolated profile before any rollout. Tags already published are immutable; an unsuccessful publication does not authorize reusing another published tag.
- Local dev is separate. The machine-local `.agents/skills/robbo-orca/SKILL.md` describes the launcher, `orca-dev-copy`, Vite HMR and agreed restarts; it is ignored and has no fork commit. The checked-in [FORK run notes](../../FORK.md#run) describe the baseline dev setup. Do not conflate either with release smoke tests.

Commits: `70d3840c942`, `f002f226ff0`, `cdc1abd415c`, `d054758c5a1`; upstream cut conflict resolved in `fe17fd5cced`.
