# Release Records

These records preserve version-specific scope, implementation plans, release
decisions, and the evidence available at each stage. A historical Pending row
is not a live status report. A publication decision is not physical hardware
acceptance.

Use the [Release and Updater Guide](../RELEASING.md) for the maintained procedure,
[Testing](../TESTING.md) for checks, and the [Changelog](../../CHANGELOG.md) for
shipped changes. The [documentation index](../README.md) covers current guides.

| Version | Record | Evidence boundary |
| --- | --- | --- |
| 1.4.1 | [Frame pacing and source reuse](RELEASE_1.4.1.md) | Published 2026-12-24 UTC. Public packages and updates from 1.4.0 passed on macOS, Windows and Linux. |
| 1.4.0 | [Interactive 3D and playback](RELEASE_1.4.0.md) | Published 2026-12-16 UTC. Bundled media tests and public 1.3.4 updates passed on macOS, Windows and Linux. |
| 1.3.4 | [Preview recovery](RELEASE_1.3.4.md) | Published 2026-11-19 UTC. Installer and updater checks passed on macOS, Windows and Linux. A throttled Mac retry installed the public update after an interrupted download. |
| 1.3.3 | [Distribution notices and licensing groundwork](RELEASE_1.3.3.md) | Published 2026-11-09 UTC; exact-main CI, source/notice gates and three-platform installer/updater checks passed. Public hashes/source manifests and local Mac DMG/notice checks passed; local updater download failure and verified-installer fallback are recorded. |
| 1.3.2 | [Video Soundtrack Playback](RELEASE_1.3.2.md) | Published 2026-10-29 UTC; exact-main CI, three-platform installer/updater checks, local Mac updater/launch and Dev listening checks passed. Windows/Linux audio hardware remains untested. |
| 1.3.0 | [Native Video I/O](RELEASE_1.3.0.md) | Published 2026-10-14 UTC; exact-main CI, three-platform installer/updater checks and independent local Mac acceptance passed. Physical transport/performance follow-ups remain explicit. |
| 2026-10-10 Dev | [Native NDI and Syphon](NATIVE_VIDEO_IO_DEV.md) | Original plan and installed Mac development evidence. |
| 1.2.0 | [Fractal Accents](RELEASE_1.2.0.md) | Published 2026-10-05 UTC; exact-main CI, three-platform installer/updater checks and independent local Mac acceptance passed. Physical follow-ups remain explicit. |
| 1.1.0 | [Spatial ASCII](RELEASE_1.1.0.md) | Published 2026-09-29; exact-main CI, all three platform installer/updater hops and independent local Mac acceptance passed. Physical follow-ups remain explicit. |
| 1.0.5 | [macOS compatibility and issue follow-ups](RELEASE_1.0.5.md) | Records deployment-target and compiler corrections, public artifacts and remaining physical acceptance. |
| 1.0.4 | [Cycling and performance release](RELEASE_1.0.4.md) | Tracks source, CI, artifacts and installed/hardware acceptance separately. |
| 1.0.3 | [Camera Pop Out corrective release](RELEASE_1.0.3.md) | Records Windows owner acceptance and the 2026-09-04 Linux physical camera testing deferral. The current follow-up checklist is linked from [Testing](../TESTING.md#hardware-and-platform-checks). |
| 1.0.2 | [Native output lifecycle corrective release](RELEASE_1.0.2.md) | Retains the release contract and macOS common-flow acceptance; it does not establish physical Windows/Linux acceptance. |
| 1.0.1 | [Camera, playlists, screenshots, and Reports](RELEASE_1.0.1.md) | Pre-release snapshot; its Pending CI/public-artifact and hardware rows are preserved as historical evidence. |
| 1.0.0 | [Release readiness and acceptance](RELEASE_1.0.0_RC.md) | Retains local, CI, installed Mac, Windows owner, and Linux VM evidence. VM acceptance does not establish physical Linux camera/audio/GPU coverage. |
| 0.9.11 | [Palette, glyph, and density implementation](RELEASE_0.9.11_PLAN.md) | Completed implementation plan and local M1 Max evidence; reference-floor physical performance acceptance was not claimed. |

When adding a record, state its version, date/evidence stage, exact artifacts,
and acceptance boundaries. Keep reusable procedures in the release guide and
prospective work in the [Roadmap](../ROADMAP.md).
