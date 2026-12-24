# 1.4.1 frame pacing and source reuse

The preview and camera mixer share a frame scheduler that tolerates early
display callbacks and skips missed deadlines. Where possible, the renderer
and native video bridge reuse unchanged source pixels. Controls, transitions
and audio effects can still update between video frames. Native Pop Out
clock changes are on the [Roadmap](../ROADMAP.md#renderer-consistency-and-performance).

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

The candidate targets macOS on Apple silicon, Windows x64 and Linux x64.
Desktop CI, public packages and updates from 1.4.0 are pending.

## Rollback

Quit Remix and reinstall [1.4.0](https://github.com/aindaco1/ascii-vj-remix/releases/tag/v1.4.0).
This patch leaves the preset format unchanged.
