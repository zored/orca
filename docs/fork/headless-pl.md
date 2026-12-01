# Headless server and PL

Robbo wanted a headless Orca on PL without building on the VPN host. [Fork release CI](release-workflow.md) packages a Linux x64 glibc orcad runtime with Node. This is an upstream server runtime plus fork changes, not a new daemon or protocol.

- [Workflow](../../.github/workflows/robbo-mac-build.yml) builds the template, then calls `config/scripts/orcad-distribution/server-artifact/pack-orcad-server-artifact.mjs`. The archive carries its SHA-256 and source commit. CI tests start and pairing on Ubuntu 22.04 without system Node.
- PL rollout reference (historical, verify before reuse): `orca-pl.service` under user `orca-pl`, install `/opt/orca-pl`, profile `/var/lib/orca-pl/profile`, listener `127.0.0.1:4174`. Pair across an SSH loopback tunnel, not a public listener; keep pairing codes private. Host networking and the VPN are outside the fork package. Record previous artifact/profile and check host pressure and VPN health separately at idle and with a real workload.
- The desktop's SSH update path is separate: [FORK.md](../../FORK.md#remote-orcad-from-the-fork) describes native prebuild slots, mobile web, ripgrep and the orcad template. Keep `package.json` upstream version, fork tag and orcad content-hash provenance distinct.
- Merge the build/packer/launcher/template chain and keep platform-matched native prebuilds. Run CI pair/start before selecting a new artifact. Do not treat an SSH or PL run as verified from a macOS DMG test.

Commits: `cdc1abd415c` (CI), `76f52353ffb`, `959d87829da` (SSH provenance); historical PL artifact `v1.4.277-robbo.3`.
