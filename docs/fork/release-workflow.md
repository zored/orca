# Fork release workflow

[GitHub Actions](../../.github/workflows/robbo-mac-build.yml) packages macOS arm64 (DMG/ZIP), Windows x64 (NSIS/ZIP), and the [headless Linux x64 server](headless-pl.md). A manual run on `robbo` uploads Actions artifacts only. A push of a `v*-robbo.*` tag publishes all three platforms to the same GitHub Release once every build passes.

- Windows outputs are `orca-windows-x64-setup.exe` and `orca-windows-x64.zip` in the `robbo-windows-x64` artifact. Extract the ZIP and run `Orca.exe` without installing; it still uses the normal Orca profile. Windows ARM64 is not built. Both files are unsigned, so SmartScreen may warn.
- The macOS app is ad-hoc signed and not notarized. The [macOS config](../../config/robbo-mac-builder.config.cjs) and [Windows config](../../config/robbo-windows-builder.config.cjs) set the fork app ID (`dev.robbo.orca`) and disable update feeds. Update by installing a newer fork build.
- Since v1.4.289, the macOS workflow runs `pnpm build:menu-bar-macos` before packaging. Electron-builder requires the resulting Menu Bar app.
- CI sets `ORCA_LOCAL_BUILD_VERSION` from the tag or uses a workflow-run suffix for dispatch and verifies the packaged version. Keep the upstream `package.json` version; the tag and Linux commit file identify the source.
- Updater lifecycle in `src/main/updater/lifecycle/` checks fork packaging before automatic and menu-driven checks. No new IPC or preference. Keep the packaged-fork guard through any upstream updater restructure.
- Keep upstream `.github/workflows/release-cut.yml` and release metadata upstream-owned; carry the separate robbo workflow, configs and updater guard. When packaging changes, dispatch the workflow and check the Windows EXE/ZIP, macOS DMG/ZIP, and Linux archive, checksum and commit file. Install to an isolated profile before rollout. Do not move published tags.
- Local dev is separate. The machine-local `.agents/skills/robbo-orca/SKILL.md` describes the launcher, `orca-dev-copy`, Vite HMR and agreed restarts; it is ignored and has no fork commit. The checked-in [FORK run notes](../../FORK.md#run) describe the baseline dev setup. Do not conflate either with release smoke tests.

Commits: `70d3840c942`, `f002f226ff0`, `cdc1abd415c`, `d054758c5a1`; upstream cut conflict resolved in `fe17fd5cced`.
