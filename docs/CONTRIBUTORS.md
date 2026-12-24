# Contributor Guide

The [shared desktop migration](SHARED_DESKTOP_MIGRATION.md) records the pinned
Platform packages, original Dust Wave relay additions licensed under MIT, and
independent rollback. Upstream ASCILINE code is excluded from that extraction.

This guide is for people who want to build, test, document, or extend ASCII VJ
Remix.

The project is a local-first native Tauri renderer lab. Treat that as a
constraint when contributing: avoid online runtime dependencies, keep broad
filesystem access out of the app, and preserve renderer quality whenever a
desktop-only feature is added.

## Repository Map

| Path | Purpose |
| --- | --- |
| `index.html`, `style.css`, `app.js` | Main renderer lab UI and control logic. |
| `renderers/gpu/` | GPU renderer, media source abstraction, WebGPU/WebGL2 backends, and renderer assets. |
| `renderers/desktop/` | Tauri adapter and output-display helpers. |
| `renderers/shared/midi-mapping.js` | UC-33e profile, mapping validation, scaling, soft takeover, and event coalescing. |
| `assets/branding/` | Canonical app artwork used to generate platform icons. |
| `src-tauri/` | Tauri v2 desktop shell, native output window, media registry, audio providers, FFmpeg media engine, capabilities, generated icons, and packaging config. |
| `media/` | Built-in demo image/video and hidden development fixtures. |
| `experiments/` | Legacy/adaptive codec vector and stream experiments. |
| `scripts/` | Build checks, Podman setup, release helpers, updater helpers, FFmpeg staging/build scripts, and smoke tests. |
| `docs/` | [Documentation index](README.md), user/developer guides, practice guides, release records, and performance evidence. |

## Prerequisites

Minimum development tools:

- Node.js 24 or newer.
- npm.
- Rust stable toolchain with Cargo.
- Git.
- A current browser. Chromium is preferred for WebGPU testing.

Platform-specific desktop prerequisites:

- macOS: full Xcode and its Metal toolchain for Syphon.
- Windows: Visual Studio Build Tools with the C++ workload and WebView2
  runtime.
- Linux: WebKitGTK 4.1 development packages, appindicator, ALSA development
  headers, librsvg, OpenSSL, patchelf, and build tools. Native NDI discovery also
  requires the Avahi client/common libraries and a running `avahi-daemon` service.

Optional but useful:

- Podman for the reproducible Linux dev shell and Python/OpenCV experiments.
- FFmpeg/ffprobe for media-engine development.
- Playwright dependencies for browser smoke tests.
- GitHub CLI for release secret management.

## First-Time Setup

Install JavaScript dependencies:

```bash
git submodule update --init shared/dust-wave-platform
npm ci
npm run video-io:stage
```

SDK staging downloads pinned build inputs from official sources. It supports
macOS arm64 and Windows/Linux x64, and must run before desktop builds/checks.
The browser-only development path does not use native transports. See
[native runtime packaging](RELEASING.md#native-video-runtime-packaging).

To test the queue locally, build the [optional YouTube Dev package](#optional-youtube-dev-package).

### Local development

Run the browser dev server:

```bash
npm run dev
```

Open:

```text
http://127.0.0.1:8010/
```

Run the static smoke test:

```bash
npm run smoke:static
```

Run the desktop app in development mode:

```bash
npm run tauri:dev
```

Run the main desktop validation gate:

```bash
npm run check:desktop
```

Use `npm test` for standard development testing: the existing desktop gate,
static browser smoke, and live Jev review of synthetic behavior evidence.
`npm test -- --offline` explicitly skips the hosted review. See
[Jev development testing](TESTING.md#jev-development-testing) for local setup.

On macOS workspaces stored under iCloud Drive, the Tauri build helper redirects
target output to `/private/tmp/ascii-vj-remix-tauri-target` so iCloud extended
attributes do not break app signing. You can override the build directory with
`ASCILINE_TAURI_TARGET_DIR` or `CARGO_TARGET_DIR`.

## Optional YouTube Dev package

On Apple silicon, Windows x64 or Linux x64, stage video I/O and FFmpeg
as for a normal desktop build. Run `npm run licenses:sources` followed by
`npm run bundle:youtube:dev`. The [packager](../scripts/bundle_youtube.mjs)
checks pinned inputs, builds the isolated Dev identity and runs a local
playlist and sound test against each extracted payload. The Windows build
uses the WebView2 offline installer and stages an isolated MSYS2 UCRT64
Python interpreter for the upstream yt-dlp zip application. See
[the staging script](../scripts/lib/windows_python.mjs). Linux requires the usual AppImage
runtime preparation plus unzip and bsdtar on the build host.

On Mac, use an Apple Development signing identity. Only Deno gets JIT.
Open `youtube-dev/ASCII VJ Remix Dev.app` in the Tauri target directory.
Other platforms use the usual Dev installer output directories. The
helpers are under `resources/youtube` on Mac and Windows. Linux uses
`usr/libexec/ascii-vj-remix-dev/youtube` so the AppImage tooling does not
rewrite them. All three put notices in `resources/licenses`. Quit other Dev
instances first because they share preferences and cache. Standard Dev builds
omit the queue helpers.
See [component sources and notices](../third_party/youtube/NOTICE.md).

The release workflow sets `ASCILINE_YOUTUBE_RELEASE=1` for both the
Rust build and packaging. Production Linux helpers have a separate path,
`usr/libexec/ascii-vj-remix/youtube`. The Mac build signs the Python
framework and nested binaries before Tauri copies them into the app.
Windows and Linux run installer checks on disposable runners with the
production identifier and no updater feed or release secrets. The Mac
runner uses the Dev identifier and ad hoc signatures.

To refresh the offline notices, run the following after staging sources.

```sh
python3 scripts/collect_deno_notices.py "$DENO_SOURCE/Cargo.lock" "$CRATE_CACHE" third_party/youtube/Deno-Dependencies.txt.gz
python3 scripts/collect_curl_notices.py
```

Review upstream notices and update their SHA-256 values in
`third_party/youtube/inputs.json`. The [component inventory](../third_party/youtube/NOTICE.md)
lists remaining checks.

## Build cleanup

Keep the current installed Dev app, its optimized `release` build cache,
`node_modules`, the current `dist` bundle, staged FFmpeg/NDI/Syphon resources and
the pinned SDK staging cache for local development and testing. Once build/test
processes have stopped, the generated `debug` tree and obsolete smoke outputs
can be removed. The next debug build
recreates its cache; `npm run tauri:dev` and `npm run check:desktop` remain the
normal development commands.

After a published release passes installer/updater acceptance, remove obsolete
CI package copies and merged release branches. Retain the current development
installers, tracked release evidence, signing identities, local configuration,
user media/preferences/reports, and published release assets used for updater
baselines. Other managed worktrees require their own lifecycle check before
archiving.

## Common Commands

| Command | Use |
| --- | --- |
| `npm run dev` | Browser dev server on `127.0.0.1:8010`. |
| `npm run build` | Vite production build plus runtime asset copy. |
| `npm run preview` | Preview the production build. |
| `npm run video-io:stage` | Stage pinned NDI/Syphon runtime libraries and notices. |
| `npm run tauri:dev` | Tauri desktop dev mode. |
| `npm run tauri:build:dev -- --bundles app` | Optimized macOS development app. |
| `npm run bundle:debug` | Build and validate a local debug desktop bundle. |
| `npm run bundle:test` | Windows release-profile development EXE/MSI with staged FFmpeg. |
| `npm run bundle:test:linux` | Linux development AppImage, deb, and rpm with staged FFmpeg. |
| `npm run icons:generate` | Regenerate platform icons from the canonical source. |
| `npm run midi:probe` | List MIDI ports; add `-- --connect` to open both mioXC directions. |

The [Testing quick reference](TESTING.md#quick-reference) owns validation
commands; its [recommended check sets](TESTING.md#recommended-check-sets)
explain which to run for a change.

For native timing work, collect a [desktop benchmark](PERFORMANCE.md#native-output-clock-benchmark)
before changing the code. The optional [MusicNet benchmark](TESTING.md#musicnet-audio-response)
checks audio modulation separately using local recordings and labels.

Same-repository pull requests also package updater-disabled development
artifacts after the platform's desktop gate passes. The unsigned `ASCII VJ
Remix Dev` Windows installer is built in release mode, verifies the graphical
PE subsystem, and installs alongside the production identity. Linux produces
AppImage, deb, and rpm packages from the same development identity. CI builds
and verifies the pinned FFmpeg/ffprobe resources for each package set before
bundling. The
`ascii-vj-remix-windows-test-<commit>` and
`ascii-vj-remix-linux-test-<commit>` artifacts are retained for 14 days. See
[Linux VM QA](LINUX_VM_QA.md) for the maintained VM matrix.

## Podman Development Shell

The repo includes a Podman setup for a reproducible Linux environment on macOS
and Linux. It is especially useful for Python/OpenCV codec experiments and for
avoiding host Python/OpenSSL differences.

```bash
scripts/podman-doctor.sh
scripts/podman_build.sh
scripts/podman_venv.sh
scripts/podman_run.sh bash
```

The Podman image defaults to Node 24. To smoke-test a newer even-numbered Node
release:

```bash
NODE_MAJOR=26 scripts/podman_build.sh
```

Run the legacy codec/vector suite through Podman:

```bash
scripts/podman_codec_tests.sh
```

For long-running commands, the Podman wrapper can restart unexpected exits:

```bash
PORT=8010 ASCILINE_RESTART=1 scripts/podman_run.sh python -m http.server 8010 --bind 0.0.0.0
```

If a port is already in use, pick another host port:

```bash
HOST_PORT=8011 CONTAINER_PORT=8010 ASCILINE_RESTART=1 scripts/podman_run.sh python -m http.server 8010 --bind 0.0.0.0
```

## Development Rules

- Keep runtime behavior local-first. Do not add CDNs, online decoders, hosted
  fonts, analytics, remote provider SDKs, or runtime codec downloads.
- Keep user-selected files behind explicit user selection.
- Do not add broad home-directory or filesystem grants.
- Keep the normal Source UI focused on static local sources. Stream mode remains
  development-only.
- Preserve the Vite/static smoke harness and renderer portability when adding
  desktop-only Tauri features.
- Keep stats overlay user-controlled. Randomization, presets, and audio
  reactivity must not silently turn it off.
- Avoid renderer restarts when switching presets, audio settings, or live-safe
  controls.
- Run appropriate checks before opening a PR.

Use the project practice docs when changing shared behavior:

- [Security](SECURITY.md): Tauri capabilities, local media, permissions,
  updater signing, FFmpeg sidecars, and secret handling.
- [Performance](PERFORMANCE.md): renderer FPS, native Pop Out, source switching,
  camera latency, audio response, and optimized-build validation.
- [Testing](TESTING.md): check selection, smoke coverage, release checks, and
  manual hardware validation.
- [Accessibility](ACCESSIBILITY.md): keyboard, focus, labels, contrast, and
  dense-control best practices.
- [Internationalization](I18N.md): current language boundary, string ownership,
  and localization-safe UI rules.

## Frontend and Renderer Work

The app uses vanilla HTML/CSS/ES modules with Vite. There is no React/Svelte
application layer.

Important state concepts:

- `params`: canonical persisted renderer state.
- `effectiveParams`: live render state after audio reactivity or other
  non-persistent modulation.
- `SOURCE_PRESETS`: visible built-in sources.
- `BUILTIN_PRESETS`: read-only preset library.
- `StaticRuntime`: browser media source plus WebGPU/WebGL2/Canvas renderer.
- `StreamRuntime`: legacy/dev stream path.
- `AudioReactiveRuntime`: local audio analysis and effective-param modulation.

When adding a visible control:

1. Add it to the canonical parameter model.
2. Add control metadata.
3. Add conditional visibility rules if it is not valid for every source/backend.
4. Route changes through the same setter path as sliders, presets, WTF mode, and
   MIDI.
5. Verify it works live without restarting media unless it is explicitly a
   structural renderer/source change.

## Desktop and Tauri Work

Tauri commands are declared in `src-tauri/src/lib.rs` and gated through
capabilities in `src-tauri/capabilities/`.

Keep capabilities narrow:

- Main window: media selection, output management, audio providers, updater.
- Output window: minimal listen/close/fullscreen permissions only.

The MIDI command surface is main-window only. Native MIDI code lives
in `src-tauri/src/midi.rs`; the first supported port is the DIN-connected
mioXC. Do not grant MIDI or SysEx commands to the output window. See
[MIDI_UC33E](MIDI_UC33E.md) before changing the hardware profile.

Select the [MIDI checks](TESTING.md#midi-uc-33e-or-sysex-changes) for mapping,
transport, or SysEx changes.

The production CSP in `src-tauri/tauri.conf.json` intentionally blocks
arbitrary remote HTTP(S) connections. If you need a new protocol or resource
path, update the policy deliberately and run:

```bash
npm run check:tauri-policy
```

The app icon has one source of truth:
`assets/branding/ascii-vj-remix-app-icon-1024.png`. Do not hand-edit the
platform files under `src-tauri/icons/`. Regenerate and verify them with:

```bash
npm run icons:generate
npm run check:icons
```

## macOS Permissions During Development

Production and development use separate app identities:

```text
ASCII VJ Remix      com.asciline.remix
ASCII VJ Remix Dev  com.asciline.remix.dev
```

`npm run tauri:dev`, `npm run bundle:debug`, and
`npm run tauri:build:dev` automatically apply `src-tauri/tauri.dev.conf.json`.
Do not use a production-named bundle for local Camera, Microphone, or System
Audio testing.

Install an Apple Development signing identity through Xcode, or select another
Apple team identity with `ASCILINE_CODESIGN_IDENTITY`. Bundled video libraries
require a Team ID for hardened-runtime library validation; the older self-signed
`desktop:codesign:local` identity cannot load them.

Build, install, and launch the development app:

```bash
npm run desktop:run-local -- --build
```

The local runner installs `~/Applications/ASCII VJ Remix Dev.app`, verifies
`com.asciline.remix.dev`, and refuses ad-hoc signing by default. For a disposable
build that will not receive persistent privacy grants, explicitly opt in with
`ASCILINE_ALLOW_ADHOC_LOCAL=1`.

Override `ASCILINE_CODESIGN_IDENTITY` only when deliberately testing a
different stable signing identity.

Reset development privacy grants when needed:

```bash
tccutil reset Camera com.asciline.remix.dev
tccutil reset Microphone com.asciline.remix.dev
tccutil reset ScreenCapture com.asciline.remix.dev
tccutil reset AudioCapture com.asciline.remix.dev
```

## FFmpeg and Media Engine Work

The Rust/FFmpeg pipeline provides local stream/media preparation without
bundling Python in production. Python/OpenCV remains development and reference
infrastructure.

Development commands use these environment variables when set:

```bash
ASCILINE_FFMPEG=/path/to/ffmpeg
ASCILINE_FFPROBE=/path/to/ffprobe
```

The Podman wrappers use the executable on PATH and the selected default
engine, preserving `CONTAINER_HOST` and `CONTAINER_CONNECTION`. They never
start, stop, or restart shared VMs. Start/select one at the host level (or use a
login service) before launching projects. `ASCILINE_PODMAN_MACHINE` remains an
optional explicit connection override when neither standard endpoint is set.
Use distinct `HOST_PORT` values for concurrent services. A busy port fails
without killing its owner; each runner uses its own process-specific container
name. VM upgrades/restarts belong to an idle maintenance window across all
projects. Run `bash scripts/test-podman-env.sh` for safe failure coverage.

Preview the media pipeline:

```bash
npm run media:decode-preview -- media/demo-video-2.mp4 96 54 2
npm run media:pipeline-preview -- media/demo-video-2.mp4 96 54 12 5 false
npm run media:native-session-preview -- media/demo-video-2.mp4 96 54 12 5 true 4
```

Run the [FFmpeg and media checks](TESTING.md#ffmpeg-and-media-engine) when
changing frame preparation, decode, or native media sessions.

The release workflow uses reviewed FFmpeg/ffprobe sidecars. Stage local binaries
with explicit provenance:

```bash
npm run ffmpeg:stage -- --ffmpeg /path/to/ffmpeg --ffprobe /path/to/ffprobe --license LGPL-2.1-or-later --source "reviewed reproducible build notes"
npm run check:ffmpeg-resources
```

The release workflow builds FFmpeg from the pinned official 8.1.2 source
tarball with network protocols disabled and stages LGPL-compatible sidecars.
Do not commit generated sidecar binaries or private release keys.

## Release and Updater Work

Follow the [Release and Updater Guide](RELEASING.md) for packaging, signing,
publication, immutable artifacts, and post-publication acceptance. Use
[Testing: Release and Updater](TESTING.md#release-and-updater) for check selection.
Version-specific evidence lives in [release records](releases/README.md).

## Pull Request Checklist

Choose the smallest useful [recommended check set](TESTING.md#recommended-check-sets)
and complete the applicable [manual smoke checks](TESTING.md#manual-smoke-checklist).
For documentation moves, also verify relative links, heading anchors, and path
references; `git diff --check` alone does not check links.

## Contribution Flow

1. Create a focused branch.
2. Keep changes scoped to the feature or bug.
3. Add or update tests when behavior changes.
4. Update docs when user-facing behavior, release process, or architecture
   changes.
5. Run the relevant checks.
6. Open a PR with:
   - what changed.
   - why it changed.
   - how it was tested.
   - any known limitations.

## License

This fork retains the MIT License with an Anti-Advertisement Restriction in
[LICENSE](../LICENSE). It is not the standard MIT license. Its text is unchanged
from upstream commit
[`95a3029679b0761663171f5b9afcf28a086a8b3c`](https://github.com/YusufB5/ASCILINE/blob/95a3029679b0761663171f5b9afcf28a086a8b3c/LICENSE)
(May 3, 2026), which is present in this fork's history. The SHA-256 of both files
is `7fb645f1d4eafa849eaf8332b0e32ab0c9d4f6b4c42a648c45e5edaf783e159b`.

Upstream adopted a different license notice on September 3, 2026 in
[`9921b0dfddfebdcaa7081cfca918fc668a330e06`](https://github.com/YusufB5/ASCILINE/blob/9921b0dfddfebdcaa7081cfca918fc668a330e06/LICENSE):
AGPL-3.0-or-later for its Python engine/server and standard MIT for its JavaScript
client SDK/decoders. Yusuf reported that change in
[#38](https://github.com/aindaco1/ascii-vj-remix/issues/38). On September 16, 2026,
the fork maintainer chose to retain the existing license and document this
provenance; no upstream code or new license text was imported in that review.

Before importing later upstream code, record the exact revision, affected files,
and their applicable notices and review compatibility with this fork. Do not
assume the current upstream notice describes this fork, or assign its new SDK
license to the older copied code without checking provenance. Bundled third-party
assets and sidecars retain their own notices (including
[Unifont](../third_party/unifont/README.md) and
[FFmpeg](../src-tauri/resources/ffmpeg/README.md)).

Contributions must be compatible with that license and with the project's
local-first runtime policy.

## Native Video Runtime Setup

After `npm ci`, run `npm run video-io:stage`, then
`npm run check:video-io-resources`. The staging script downloads official SDK
archives, checks pinned hashes and copies runtime libraries and required notices. macOS
also builds the pinned Syphon framework. It uses `ASCII_VIDEO_SDK_CACHE` or a
system temporary cache. Read the bundled NDI and Syphon notices before building
or redistributing these separately licensed components. Supported build hosts
match current release architectures: Mac arm64 and Windows/Linux x64.

Build with `npm run tauri:build:dev -- --bundles app` on Mac, then
`npm run desktop:run-local`. With bundled libraries, the local installer prefers
an installed Apple Development signing identity; set `ASCILINE_CODESIGN_IDENTITY`
for another Apple team identity. A self-signed certificate has no Team ID and
cannot load these libraries under hardened runtime. The script fails with a
clear instruction if no suitable default identity is available. Production
signing and the `com.asciline.remix.dev` identity remain separate.

The desktop and release workflows stage the same pinned inputs on each platform.
Browser-only development still works without native SDKs; transport controls
appear only in Tauri.
