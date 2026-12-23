# Tauri frame pacing and source transfers

Measured December 23, 2026 on an Apple M1 Max MacBook Pro with 64 GiB, macOS
27.3 and one built-in Retina display. The baseline is commit `a14c4091`.
Both sides used the repository's optimized, locally signed Tauri Dev app.
The frontend, Rust video bridge, FFmpeg and native GPU presenter ran on the Mac.

## Desktop results

The table gives preview renders per second. Each cell shows baseline → candidate.
Only the last column measures native presentation, using the Mac display-link
log after startup. It counts successful presents, without measuring physical scanout.

| Workload | Preview alone | With Pop Out | During transitions | Native presents/s |
| --- | ---: | ---: | ---: | ---: |
| WebGPU, 60 FPS | 40.5 → 59.2 | 40.5 → 57.5 | 35.0 → 58.4 | 60.0 → 60.0 |
| WebGPU, 30 FPS | 22.2 → 29.8 | 22.6 → 30.0 | 22.6 → 29.8 | 60.1 → 60.1 |
| WebGL2, 60 FPS | 39.8 → 58.4 | 39.9 → 59.1 | 31.8 → 58.7 | 58.5 → 60.0 |
| Canvas2D, 60 FPS | 50.2 → 53.9 | 48.2 → 51.6 | 46.5 → 49.1 | 60.0 → 60.0 |

The preview recorded each timing sample after submitting the GPU work or drawing the Canvas frame.
For the 60 FPS WebGPU preview, the 95th percentile of the individual intervals
was 34–35 ms before and 18–25 ms after. This uses adjacent completion timestamps. The standard UI smoke's
500 ms FPS samples are a separate measure.

WebGL2 uploaded 24.0 source textures/s during a 59.8 FPS Pop Out preview
in the second candidate run. The baseline uploaded once per draw. WebGPU
still imports an external texture for every HTML video render.

**Canvas decision.** Reusing input pixels on playing video raised average FPS
but increased the 95th-percentile transition interval from 22–26 ms to
33–41 ms in two trials. The final implementation keeps the consistent input
read for playing Canvas video. Its transition interval was 23 ms at the 95th
percentile. Stills and paused media can reuse one unprocessed sample.
The final Canvas image is always redrawn.

## Local sharing pipeline

For this test a native video I/O Pop Out used the 1080p60 setting with
NDI and Syphon disabled. Both builds sent full 1920 × 1080 RGBA packets over
real Tauri IPC. The native worker compared the full bytes of each new frame
with the previous one just before upload. This temporary counter retained one
extra source frame in both builds. The application ships without that probe.

Three complete trials per build contributed about 30 seconds of sharing each
across the Pop Out and transition phases. An incomplete baseline run was
repeated. The table combines both output phases. A longer follow-up pair
had hidden samples on both builds and is excluded from the visible results.
In those hidden trials the native worker still rendered roughly 50 times/s
while WebKit sent only about one source packet/s on both builds.

| Metric | Before | After |
| --- | ---: | ---: |
| Frame payload, MiB/s | 325.2 | 179.8 |
| Source packets consumed | 1,232 | 687 |
| Consecutive identical images | 531 | 0 |
| Changed source images/s | 23.2 | 22.7 |
| Preview renders/s | 42.0 | 47.4 |
| Native renders/s | 51.3 | 52.0 |
| Reported staging drops | 0 | 0 |

Frame traffic fell 44.7%. The rate of changed images fell by 0.5/s. Individual
trials measured 21.81, 23.84 and 23.97 changes/s before, then 21.94, 22.31 and
23.83 after. The runs overlap, so this comparison cannot rule out a small
loss of source frames. A newer frame can replace an older one before upload
without incrementing the staging drop counter.

Consecutive changes measure how often the worker received different pixels.
They cannot establish the identity or latency of each original media frame.
The latest-frame pipeline can skip source frames under load. Native render
counts cover the local worker. A remote receiver, a second physical display
and sustained 1080p60 output remain unverified.

## Method and checks

- The built-in UI performance smoke used `media/point-click-test-30s.mp4`
  (1080p24), synthetic pulse-reactor features and roughly five seconds per
  phase. The third phase cycled numeric transitions every 0.55 s. GPU runs
  kept a 640 × 240 grid and a 3840 × 2160 render surface. Canvas2D used
  120 × 45 and 720 × 405 in both builds.
- Temporary copies used private webviews and disabled device startup.
  A strip of the full-size preview stayed visible at the screen edge without
  keyboard focus. Covered-window pilots were throttled by WebKit and excluded.
  Fully hidden or minimized operation can still slow down.
- Rates pool frame counts over measured time. WebGPU and WebGL2 at 60 FPS
  each had two trials per build, with one WebGL2 baseline rerun for visibility.
  The first WebGL2 baseline slowed during transitions and missed the native
  source feed threshold. Its data is included. The 30 FPS target used one
  pair. Canvas compares two baseline trials with one final trial. The native
  column averages the per-run rates. The 30 FPS control applied to the preview.
- The desktop preset sweep passed 96/96 with 68 accelerated and 28 Canvas
  presets. A separate Chromium comparison matched 16/16 RGBA buffers across
  WebGPU, WebGL2, Canvas2D and Pixel Canvas using deterministic synthetic input,
  a held frame, a brightness change and a new source frame.
- The offline checks also covered renderer fallback, missing and stalled
  video callbacks, paused seeks, FFmpeg playback clocks, alpha, ASCII copying,
  MIDI, audio modulation, source changes, synthetic camera mixing and timer
  recovery. Simulated display clocks covered 60, 90, 120 and 144 Hz.
- These are short local regression checks. They give no CPU, battery, lower-end
  hardware, Windows or Linux performance guarantee. The application's normal
  startup, permissions, sharing defaults, output sizes, codecs and shaders
  are unchanged.
