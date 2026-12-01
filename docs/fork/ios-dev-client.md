# Sideloadable iOS dev client

Robbo wanted to try native UI changes, including [Larger list rows](larger-list-rows.md), without replacing the App Store app or needing local Xcode. The opt-in Expo client connects to Metro after installation; native dependency or app-config changes still need a fresh build. An unsigned IPA needs separate device signing.

- [Mobile runbook](../../mobile/README.md), [Expo config](../../mobile/app.config.js) and [CI workflow](../../.github/workflows/orca-ios-dev-ipa.yml) own `ORCA_IOS_DEV_CLIENT`, dev identity and IPA packaging. The workflow was pointed at `robbo`. No UI setting, locale or IPC.
- Keep the development identity and unsigned artifact separate from iOS/App Store CI and production push entitlements. Desktop's mobile-web bundle does not ship native Appearance controls; do not count web HMR as iOS proof.
- Check the artifact contents and dev ID first, then signing/install, Metro connection and a native settings toggle on an actual device. Packaging alone does not prove install or APNs.

Commits: `ecb35c90134`, `0f42cb57199`, `84a94698edc` (earlier fork replay `947fbc2c275`, `fe6a0948032`, `c93d142d0ad`).
