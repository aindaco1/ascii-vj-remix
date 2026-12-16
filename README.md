# ASCII VJ Remix

ASCII VJ Remix is a local-first native desktop renderer lab for turning
images, videos, cameras, live video feeds, and audio-reactive signals into high-performance ASCII
and cell-based visuals.

The app is built for VJ-style experimentation: pick a source, choose a preset,
push the renderer hard, pop the output onto another display, and keep tuning
the look live while the media keeps running.

The [1.4.0 candidate](docs/releases/RELEASE_1.4.0.md) adds
[interactive 3D cells](docs/USER_GUIDE.md#interactive-3d-cells), Copy as ASCII
text and smoother clip endings. The [YouTube candidate packages](docs/USER_GUIDE.md#youtube-queue)
target Apple silicon, Windows x64 and Linux x64. They include the playback
tools for video, playlist and channel links. Publication remains on hold.

The current published version is **1.3.4 — Preview Recovery**.
If a WebGPU preview stalls, the app can recover while keeping the current
source, playback, preset and backend preference. This release also updates
the bundled NDI runtime to 6.4.0. This free release keeps the public updater
and offline rendering. See the
[release record](docs/releases/RELEASE_1.3.4.md) for download and updater evidence.

Published artifacts are listed in
[GitHub Releases](https://github.com/aindaco1/ascii-vj-remix/releases); version-specific
acceptance evidence lives in the [release records](docs/releases/README.md).
Release history is recorded in the [Changelog](CHANGELOG.md);
prospective work belongs in the
[Roadmap](docs/ROADMAP.md).

## Quick Links

- [Download desktop releases](https://github.com/aindaco1/ascii-vj-remix/releases)
- [User guide: controls, requirements, permissions, and troubleshooting](docs/USER_GUIDE.md)
- [Documentation index](docs/README.md)
- [Contributor guide](docs/CONTRIBUTORS.md)
- [Changelog](CHANGELOG.md) and [Roadmap](docs/ROADMAP.md)

## What This Project Is

ASCII VJ Remix combines several renderer and desktop-tooling ideas:

- It started from [ASCILINE](https://github.com/YusufB5/ASCILINE), which
  provides a high-performance ASCII video streaming pipeline, Python/FastAPI
  server code, OpenCV frame preparation, adaptive WebSocket frame encoding,
  terminal playback experiments, and Canvas rendering fallbacks.
- It includes high-quality WebGPU/WebGL rendering alongside Canvas compatibility
  paths.
- It keeps the local-first spirit of a standalone creative tool. The Tauri app
  packages the renderer, demo media, fonts, native output path, and local media
  adapters so day-to-day use does not require online services.
- It uses an extreme black, white, grey, neon pink, and neon blue VJ control
  surface with compact VCR-style typography and sharp rectangular controls.

The result is a live renderer workbench for stylized ASCII/cell video output.

## Current Capabilities

- Local images, videos, cameras, and supported multi-camera mixes.
- WebGPU and WebGL2 rendering, with Canvas compatibility fallbacks.
- ASCII and cell visuals with palettes, ordered dithering, multilingual glyphs,
  and custom character ramps.
- Distinct spatial city, media tunnel, waterfront, pitched-hall, orbiting objects and recursive ruins, plus Mandelbrot, Mandelbulb and Mandelbox fractals. Edge glyphs and phosphor feedback also work on flat media.
- An optional Bright output toggle (off by default) lifts dark camera, image and video output; its setting persists across presets and launches.
- Six subtle [Fractal Accents](docs/USER_GUIDE.md#fractal-accents) add source-aware texture, small distortions or trail detail, with a persistent global Subtle Limit enabled by default.
- Built-in and user presets, saved playlists, smooth crossfades, and continuous
  randomized WTF mode. Built-in presets start in Flat Media; spatial modes are
  optional. Each WTF target has a 95% chance of Flat Media and a 5% chance
  shared equally among the other visual modes.
- Local audio reactivity from microphone/input, files, and supported
  system/display audio paths.
- Native Pop Out for another display and PNG capture of the main renderer.
- [Native video sharing](docs/USER_GUIDE.md#native-video-sharing): one NDI or
  Syphon input, independently enabled outputs, and 720p/1080p at 30/60 fps.
  Transports carry video only; 1080p60 is a performance target.
- Experimental UC-33e MIDI control through the mioXC DIN connection.

See the [User Guide](docs/USER_GUIDE.md#current-capabilities) for the full feature
set and platform limits. It also covers [system requirements](docs/USER_GUIDE.md#system-requirements),
[hardware](docs/USER_GUIDE.md#hardware-guidance), and
[battery and heat](docs/USER_GUIDE.md#battery-and-heat-warning).

Media and audio analysis stay local unless you enable a video output. NDI sends
video over the LAN; Syphon shares it with apps on the same Mac. Sharing starts
off on launch. The app bundles its runtime assets; intentional internet paths
are signed updater checks/downloads and production-only reviewed, sanitized
crash reports. The optional YouTube candidate build also contacts YouTube when
you load a link and downloads the current and next clips for local playback. See
[privacy and offline behavior](docs/USER_GUIDE.md#privacy-and-offline-behavior).

## Install Guide

### 1. Download

Download the latest desktop build from:

[https://github.com/aindaco1/ascii-vj-remix/releases](https://github.com/aindaco1/ascii-vj-remix/releases)

The current release contains a notarized Apple Silicon macOS DMG, Windows
EXE/MSI installers, Linux AppImage/deb/rpm packages, and signed updater
metadata. The Windows installers are unsigned previews.

### 2. Install on macOS

1. Download the macOS DMG. The `.app.tar.gz` file on the release is an updater
   artifact, not the primary manual installer.
2. Open the DMG and drag `ASCII VJ Remix.app` onto its **Applications** shortcut.
3. Eject the DMG, then open the installed app from `/Applications` in Finder.
4. The public macOS release is Developer ID signed, notarized, stapled,
   and accepted by Gatekeeper. Local or test builds may still require the
   normal right-click Open or Open Anyway flow.
5. Grant Camera, Microphone, Screen & System Audio Recording, or System Audio
   Recording permissions when macOS prompts for them.

### 3. Install on Windows

1. Download the Windows installer from GitHub Releases.
2. Run the installer.
3. Current Windows artifacts are unsigned previews. Windows may show Unknown
   Publisher, SmartScreen, or Defender warnings. Only continue if the installer
   came from the project GitHub Release and you accept that preview status.
4. Launch ASCII VJ Remix from the Start menu.
5. Grant camera and microphone permissions if Windows prompts.

### 4. Install on Linux

For an AppImage:

```bash
chmod +x ASCII.VJ.Remix_*.AppImage
./ASCII.VJ.Remix_*.AppImage
```

For a `.deb` package:

```bash
sudo apt install ./ASCII.VJ.Remix_*.deb
```

If the app does not launch, check that WebKitGTK, GPU drivers, and desktop
portal packages are installed for your distribution. Linux NDI discovery also
needs [Avahi libraries and its running service](docs/USER_GUIDE.md#linux-ndi-sources-do-not-appear);
the deb/rpm packages declare the dependencies, while AppImage users install them.

## First Run

1. Launch the app.
2. A clean profile starts on Demo Image with Classic Camera ASCII.
3. Search or choose a preset from the alphabetized Built-in section. Presets
   you save appear alphabetically under My Presets.
4. Use Source to switch to Demo Video, Camera, or a custom local file.
5. Tune Palette, Dither, and Glyph controls independently, or choose one of the
   built-in palette/glyph presets.
6. Use Audio Reactivity to select Mic/Input, Audio File, or System/Display
   audio.
7. Use Pop Out to create a separate output window for another screen.
8. Use WTF when you want the app to keep generating extreme or traditional
   ASCII-flavored transitions, with a 95/5 chance of flat or spatial visuals.

If the renderer does not start, press Start once. If it still does not start,
try a lower backend such as WebGL2 or Canvas2D.

For access problems, see [macOS permissions](docs/USER_GUIDE.md#macos-permissions-and-entitlements)
and [troubleshooting](docs/USER_GUIDE.md#troubleshooting).

## Development

Development instructions live in [docs/CONTRIBUTORS.md](docs/CONTRIBUTORS.md).
Testing expectations live in [docs/TESTING.md](docs/TESTING.md), and renderer
performance guidance lives in [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

The short version:

```bash
git submodule update --init shared/dust-wave-platform
npm ci
npm run video-io:stage
npm run tauri:dev
npm test
```

Development tests include live Jev review of synthetic behavior evidence.
Use `npm test -- --offline` to skip hosted evaluation explicitly; setup and
scope are documented in [Testing](docs/TESTING.md#jev-development-testing).

## Financial Support

If this project is useful to you, support [Dust Wave](https://dustwave.xyz):

- Buy something at [our online shop](https://shop.dustwave.xyz).
- Support a crowdfunding campaign at [The Pool](https://pool.dustwave.xyz), our very own crowdfunding platform.

## Contact

Email Alonso at [alonso@dustwave.xyz](mailto:alonso@dustwave.xyz).

## License

This fork retains the ASCILINE license text inherited in May 2026: MIT License
with an Anti-Advertisement Restriction. See [LICENSE](LICENSE) for the full
license and [license provenance](docs/CONTRIBUTORS.md#license) for the pinned
source and upstream's later AGPL/MIT split. This fork has not adopted that split.

In plain language: the project is broadly permissive, but the license includes
an explicit restriction against using the software to serve, deliver, or display
digital advertisements, sponsored content, or commercial marketing to end users.
Read the license itself before redistributing or building on this project.

Bundled NDI and Syphon components retain their separate
[component terms and notices](src-tauri/resources/video-io/NOTICE.md).
NDI® is a registered trademark of Vizrt NDI AB.
