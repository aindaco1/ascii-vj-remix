# 1.4.1 frame pacing and source reuse

[Published December 24, 2026](https://github.com/aindaco1/ascii-vj-remix/releases/tag/v1.4.1).
See the [installation guide](../../README.md#install-guide) for each platform.

The preview and camera mixer share a frame scheduler that tolerates early
display callbacks and skips missed deadlines. Where possible, the renderer
and native video bridge reuse unchanged source pixels. Controls, transitions
and audio effects can still update between video frames. Native Pop Out
clock changes are on the [Roadmap](../ROADMAP.md#unify-native-output-clocks-across-platforms).

## MusicNet benchmark

Developers can use [`npm run benchmark:musicnet`](../TESTING.md#musicnet-audio-response)
to compare note attacks with changes in Pulse Reactor brightness at 30 and
60 FPS. The benchmark runs offline in Chromium and measures the response
before drawing. Recordings and labels stay on the developer's machine.
The desktop installers contain no dataset.

## Desktop measurements

On December 23, 2026, optimized Tauri Dev builds on an M1 Max showed a
WebGPU preview increase from 40.5 to 59.2 FPS at a 60 FPS target. Local
1080p sharing moved 44.7% fewer bytes. The rate of distinct images received
by the native worker went from 23.2 to 22.7 per second across short trials.
The [benchmark report](../performance/tauri-frame-pacing-m1-max.md) covers
the baseline, workloads, visual checks and limits of these measurements.
Slower hardware, physical Windows and Linux systems, and live external
receivers still need [hardware testing](../TESTING.md#hardware-and-platform-checks).

## Release checks

The [release PR](https://github.com/aindaco1/ascii-vj-remix/pull/66) and
[merged commit](https://github.com/aindaco1/ascii-vj-remix/actions/runs/51524502257)
had identical trees and passed all four Desktop jobs. All 15
[production jobs](https://github.com/aindaco1/ascii-vj-remix/actions/runs/51527472107)
passed after retries for Mac runner availability. The installer tests
used the public downloads and updated 1.4.0 on Apple silicon, Windows x64
and Linux x64. Windows installers remain unsigned previews.

Independent downloads matched the [sizes and SHA-256 digests](evidence/1.4.1-publication.json)
of all 22 files. The four source archives matched their manifests and
platform-specific helper inputs. The public feed listed nine targets.
All six distinct updater packages verified against the app's public key.

On an M1 Max, a copy of the installed 1.4.0 app updated through the public
feed, relaunched and showed the Update and Reports controls. Its signature
matched the notarized DMG. Gatekeeper accepted both. The installed 1.4.1
app reported no further update and passed the offline media test.

With the lid closed and display inactive, both versions could fail to
create a display link for Pop Out. With the display awake, both opened,
responded to live parameter changes for seven seconds and reopened.

## Rollback

Quit Remix and reinstall [1.4.0](https://github.com/aindaco1/ascii-vj-remix/releases/tag/v1.4.0).
This patch leaves the preset format unchanged.
