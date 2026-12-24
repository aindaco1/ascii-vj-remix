# User Guide

This guide covers the controls, hardware requirements, permissions, privacy,
and troubleshooting for the installed ASCII VJ Remix desktop app.

Start with the [install guide](../README.md#install-guide) and
[first-run steps](../README.md#first-run). See the
[documentation index](README.md) for development and reference guides.

## Current Capabilities

### Sources

- Built-in Demo Image, used as the default startup source.
- Built-in H.264/MP4 Demo Video on macOS and Windows, with a matching VP8/WebM
  asset selected on clean Linux installations.
- User-selected local image and video files.
- [YouTube queue](#youtube-queue) in desktop releases.
- MKV selection support in the desktop file picker. If the platform webview
  cannot decode the built-in demo or a selected video, the desktop app retries
  it through the bundled FFmpeg path. Target FPS sets the preview rate.
  Video and audio keep their playback speed. With Loop off the last frame
  stays visible.
- Local webcam/camera input.
- Multiple simultaneous cameras when the operating system and desktop runtime
  allow it.
- Camera mixer layouts: grid, split row, stack, and picture-in-picture.
- Camera controls appear directly under the Source panel while Camera is active.
- Static media and camera frames stay local unless you explicitly enable a video sharing output.

### Video playback

Use **Pause** under **Source** to hold the current video frame and silence
its audio. **Play** resumes from that position. The renderer and visual
effects keep running, including in Pop Out. The main **Stop** button still
stops the renderer.

**Mute**, **Unmute** and the volume slider control the video's soundtrack.
The same settings appear under **Playback**. Audio Reactivity controls the
response of visual effects to sound. Local files using the raw FFmpeg fallback
show **No audio**. The YouTube queue has a separate audio decoder for this
case and retains its volume controls.

### YouTube queue

Open **Source → YouTube**, paste a link and choose **Load and play**.
Use only recordings you have permission to download and remix. Check
[YouTube's terms](https://www.youtube.com/static?template=terms) for restrictions
on automated access and downloads. The desktop packages for Apple
silicon, Windows x64 and Linux x64 include yt-dlp, its Python runtime, the
JavaScript solver, Deno, FFmpeg and FFprobe. No extra helper install or
first-run tool download is needed. The app still needs a supported operating
system and an internet connection to load new recordings.

- A video, Short or youtu.be link loads one recording. A playlist link or
  watch link with `list=` loads the playlist. For a channel, use its
  `/@handle` or `/channel/UC…` link. Remix reads up to 100 entries from
  the playlist or the channel's Videos tab.
- A moving bar in the queue and Source panel indicates loading. The first
  recording downloads before playback starts. Remix selects MP4
  up to 720p and accepts clips up to 512 MiB. While it plays, the next
  clip downloads. **Next ready** means you can switch without waiting for
  that download. Large files and slow networks can leave a gap.
- YouTube starts with sound enabled at the current volume. Your YouTube
  mute choice lasts for this session. Returning to local media restores
  its mute setting. If autoplay starts silently, choose **Unmute**.
- Use **Prev** and **Next**, or click the position between them to choose
  a clip. **Shuffle next** rearranges upcoming clips. **Loop** repeats a
  single video or wraps the whole queue. Preset playlists work independently.
- **Cancel loading** stops pending work. If a clip is unavailable, choose
  another row. Live streams, sign-in and private videos are unsupported.
  YouTube may also limit access to public videos.
- The queue lasts for this session. Remix keeps up to eight completed
  recordings totaling up to 1 GiB in the local cache. **Clear cache** keeps the
  current clip. Switch to a different source first to clear everything.

### Native Video Sharing

Available in the 1.3.0 candidate; see [release status](releases/RELEASE_1.3.0.md).

Select **NDI® Input** or **Syphon Input** in Source, then choose a discovered
sender under **Video I/O**. Refresh repeats discovery. Only one transport source
is selected at a time; presets and WTF keep that source. Syphon is available
only on macOS. NDI finds senders on the local network; source visibility depends
on sender settings and network/firewall permissions. On Linux, install the
Avahi libraries and keep its service running; see
[Linux NDI discovery](#linux-ndi-sources-do-not-appear).

Enable **NDI Out** and/or **Syphon Out** to share the finished visuals. Set the
output name and 720p/1080p at 30/60 fps. Pop Out can run at the same time; closing
its window does not stop either sharing switch. Output switches and live input
connections reset on launch; the name and format are remembered. Turning all
sharing off and selecting ordinary media releases the transport sessions.

Source alpha is retained where the receiving application supports it. Opaque
black stays opaque. Flat glyph backgrounds follow source coverage; spatial
scenes can generate their own visible backdrop, and displacement/feedback can
move or extend coverage. A disconnected input holds its last frame briefly,
then sends a transparent blank while attempting reconnection. A uniquely named
sender can reconnect after restarting; ambiguous renamed senders need reselection.

These transports carry video only. Use the independent Audio Reactivity controls
for microphone, system or file audio. NDI High Bandwidth output is implemented;
HX2/HX3/device compatibility awaits the published interoperability matrix.
The 1080p60 setting is a target, not a guarantee for every preset and machine.
See the [tested matrix and remaining acceptance](releases/RELEASE_1.3.0.md).

NDI® is a registered trademark of Vizrt NDI AB. [About NDI](https://ndi.video/).

### Rendering

- WebGPU renderer is the primary quality target on capable desktop runtimes.
- WebGL2 renderer is the main embedded GPU fallback.
- Canvas2D and pixel Canvas paths remain compatibility fallbacks.
- Packaged desktop views attempt WebGPU for every acceleration-eligible preset,
  then WebGL2 and Canvas2D as bounded fallbacks. Presets with an explicit
  compatibility backend retain Canvas2D on every platform.
- Native Tauri output window uses a `wgpu` presenter where available:
  - Metal on macOS.
  - D3D12 on Windows.
  - Vulkan/GLES on Linux.
- Native Pop Out preserves glyph-mode and character-set params for traditional
  ASCII presets instead of flattening them into solid cells.
- Twenty-one project-native palettes, nearest-color/luminance mapping, and ordered
  Bayer 2x2/4x4/8x8 dithering share one parameter and lookup-table contract
  across browser, Canvas, and native output paths.
- Glyph controls cover depth, offset, reverse, source/fixed color, background,
  Braille, common drawing/symbol blocks, Latin Extended, Greek, Cyrillic, CJK
  marks, Hiragana, Katakana, CJK Unified U+4E00-U+9FFF, Hangul, and custom typed
  ramps of up to 96 supported Unicode scalars.
- The neutral Unicode atlas is generated and verified offline, bundled locally,
  and loaded in bounded 1024px pages only as selected glyphs need them.
- Normal density is performance-guarded by shared column and total-cell limits.
  The global Advanced Density preference exposes up to 900 columns without a
  30 FPS guarantee and is never stored in visual presets.
- The renderer skips duplicate native source-frame uploads, reuses stable GPU
  resources, and bounds transition-time UI work without changing renderer math
  or quality settings.
- The renderer exposes live controls for grid, cell size, color, gamma,
  brightness, contrast, saturation, background blend, quantization, jitter,
  sample position, smoothing, FPS, glyph/cell behavior, and performance status.
- **Color → Bright output** is off by default. Enable it to lift dark footage; existing saved choices are retained. It strongly lifts dark colors
  before glyph selection, so low-light camera,
  image and video inputs produce brighter colors and denser glyphs. Your choice
  persists across launches, preset switches, playlists and WTF mode. Leave it
  off for the original color response; the Brightness and Gamma sliders still
  work. Pure black stays black. With a palette, the mapped colors are lifted
  while its lookup and cycling ranges stay intact; fixed glyph colors keep
  their chosen color.
- Stats overlay is enabled by default and remains user-controlled.

### Copy as ASCII text

Select the clipboard icon next to Screenshot while a glyph frame is visible.
Paste into a monospaced editor with wrapping off. Each cell contributes a
character, including spaces for fully transparent cells. Unicode glyphs keep
their original characters. Some fonts display wide characters across two
columns. The text captures the grid before 3D movement. Use Screenshot to
keep colors, camera angle and depth. Copy is disabled for solid and pixel
output, stopped or unavailable frames, and crossfades.

If clipboard access fails, press **⌘C** or **Ctrl+C** in the preselected
text dialog. Escape closes the dialog and returns focus to Copy.

### Interactive 3D cells

Start with **Space / Motion → 3D touch → View only**. Bright cells stand
higher. Adjust **Cell depth**, choose **Columns** or **Floating tiles** and
try **Auto orbit** for a slow camera move. Select an effect in the same menu
and set its strength with **Touch power**. The preview controls the audience
view. Choose **Off** to return to the original picture.

| Effect | Live action |
| --- | --- |
| Hole | Hover to swirl nearby cells. Click to pull the whole picture in and burst back out. |
| Bump | Move over the grid to raise a mound, or tap to pulse it. |
| Repel | Push cells away from the pointer, or tap for a short shove. |
| Ripple | Click to send a wave across the grid. |
| Blast | Click to toss nearby cells into the air. They tumble, land and slide home. |
| Melt | Click to make dark cells drip down and reform while brighter cells hold their position. |

A new click or tap replaces the current gesture, including during a preset
transition. **Trigger at center** works
without a pointer. Drag to orbit, Shift-drag or right-drag to pan, and scroll
or pinch to zoom. With the preview focused, use arrows to orbit, Shift +
arrows to pan, **+** and **−** to zoom, **Home** to reset the view and
**Enter** or **Space** to trigger the center. **Freeze scene** holds the
motion while video continues. **Reset scene / trails** also clears the
gesture and centers the camera.

The 3D controls stay with you when changing presets. Pointer coordinates and
camera position last only for the session. If performance drops, reduce
Columns or switch off 3D touch. Canvas uses a simpler projection.

### Presets and Live Controls

- Built-in read-only visual presets, including extreme looks such as Neon
  Sledgehammer, Gamma Sinkhole, Chrome Wound, Candy Fragmenter, Paper Shredder,
  Cyberdelic Riot, Acid Snowstorm, Terminal Collapse, and Neon Razorstorm.
- Built-in traditional ASCII presets, including Classic Camera ASCII, ANSI
  Newsprint, Terminal Mono, and Dense Typewriter.
- ASCII World Mint applies gently jittering mint line-character glyphs on a dark
  teal background to the selected image, video, or camera, inspired by
  [yeahpython's ASCII World](https://yeahpython.github.io/game/game.html).
- ASCII City Nightshift uses a near-black background, amber and sage lighting,
  and jittering dense terminal characters, inspired by
  [tweakyourpc's ASCII City](https://tweakyourpc.github.io/ascii-city/).
  Both presets animate still images even with audio reactivity off.
- Classic Camera ASCII is the default for a clean profile. Existing persisted
  profiles keep their visual settings instead of being silently reset. The
  clean-profile visual choice does not override the global Auto renderer
  preference; presets without an explicit compatibility backend use
  WebGPU/WebGL2 when the runtime supports them.
- Twenty-three read-only character presets adapted from
  [ascii.today](https://ascii.today/), including Broadway KB, Computer, Doom,
  Ghost, Modular, Standard, Univers, and Doh. The complete credited pack is in
  [ascii.today Character Presets](ASCII_TODAY_PRESETS.md).
- Built-in and My Presets are shown as separate, independently alphabetized
  sections with a live name search. The prior Point & Click Default display
  name is now the more descriptive Dense Color ASCII; its stable preset id is
  unchanged.
- Character Set, Font Family, Palette, and other selects share the same control
  geometry so traditional ASCII tuning stays aligned in the dense sidebar.
- Palette, mapping, ordered-dither, glyph-ramp, and glyph-color controls are
  independently tunable and saved through the existing visual-preset schema.
- Eleven built-in palette/glyph variants include ASCII City Nightshift, Braille,
  box drawing, CJK marks, Hiragana, Katakana, CJK Unified, and Hangul looks. The
  six additional non-cycling palettes are incorporated into existing presets.
  The four cycling palettes are covered below.
- User presets can be saved, duplicated, updated, deleted, imported, and
  exported.
- Multiple named preset playlists can be saved with reordered stable preset
  entries, one shared hold interval, and random or in-order looping. Playlist
  playback uses the existing Default Transition control, bounded to 1–5 seconds.
- Preset transitions crossfade instead of fading to black.
- Transition time is configurable.
- Editing a visual control during a preset transition stops the transition at
  the current look and keeps your edit. The interrupted look becomes Custom;
  the selected media keeps playing. MIDI visual controls follow the same rule.
- Presets preserve the active media source unless the user explicitly changes
  it.
- WTF mode continuously transitions through randomized live-safe settings and
  leans into both extreme and traditional ASCII preset families while avoiding
  pure white or pure black output. Each transition independently chooses Flat
  Media with 95% probability; the other 5% is shared equally among the ten
  spatial modes (0.5% each). This is a probability per transition, so runs can
  include consecutive flat or spatial looks. WTF checks dim footage, glyph coverage,
  fixed glyph colors, and active audio response before accepting a target. If no
  candidate or fallback is safe, it holds the current look and retries. Naturally
  black source frames remain valid. Bright Output stays under your control.

Visual presets, playlists, and WTF preserve your playback volume, mute, and loop
settings. Use the Playback controls to change them, including when loading older
saved presets.

### Pixel Art and Color Cycling

Eight original presets pair solid pixels and glyphs in four palettes: Tidal
Glass, Ember Grotto, Fern After Rain, and Violet Dusk. They transform the active
camera, video, or image and preserve its playback. Search a family name in Presets.

In the Color panel, choose a cycling palette and set **Color cycling** to
Classic (stepped) or Blend (smooth). **Cycle speed** runs from −4× to 4×;
zero freezes the current phase and negative values reverse it. **Cycle amount**
blends the moving colors with the fixed palette. Start/Stop pauses and resumes
cycling. Fixed shadows/highlights and glyph shapes remain stable while the
selected color ranges move. Older presets default to cycling Off.

These original looks are inspired by [Mark Ferrari](https://www.markferrari.com/image-archives),
[Living Worlds](https://www.effectgames.com/demos/worlds/), and the
[Amiga color-cycling examples](https://amiga.lychesis.net/specials/ColorCycling.html).
They do not include those artists' images or authored scene animations.

### Audio Reactivity

- Audio reactivity is on by default.
- Mic/input is the default audio-reactive source.
- Local audio files can drive visual modulation.
- System/display audio is supported where the operating system provides an
  audio track to the desktop app.
- Tauri desktop builds include native audio capture paths for system/input
  audio features.
- Audio analysis tracks RMS, bass, low-mid, mid, high-mid, treble, presence,
  brightness, density, transient energy, beat pulse, and spectral movement.
- Attacks follow each fresh audio reading immediately. Smoothing controls how
  quickly the response falls away; set it to zero for the sharpest response.
  Capture hardware and the display still contribute some delay.
- Dense-mix dampening and noise-floor controls help busy songs stay reactive
  without pinning jitter and beat response at maximum.
- Changing an audio slider labels the audio preset **Custom**. Selecting any
  audio preset, including the same one again, restores its slider tuning.
  The selected audio source, input device and visual look stay in place.
- Stop cancels pending capture startup as well as active reactivity. Audio
  control changes also take effect during Pop Out preset transitions.
- Audio modulation is non-persistent: it affects live effective render params
  without rewriting saved presets.
- Safe clamps prevent high sensitivity from driving the renderer into pure
  white or pure black screens.

### Pop Out and External Displays

- Pop Out creates a separate output window intended for a projector, capture
  card, or secondary display.
- Pop Out fits the entire rendered frame in the display. A different display
  aspect ratio leaves margins above and below or on the sides. Video audio
  plays once from the main window.
- The main control window remains visible and interactive.
- Pop Out draws in a native window. On macOS, effects can update between
  video frames as the display refreshes. On Windows and Linux, effects on
  local files follow the video's frame rate or 24 fps for still images.
  A fade on a 24 fps clip can look smoother in a 60 fps preview than in Pop Out.
- Output display selection is persisted when Tauri can enumerate displays.
- Single-camera output uses platform-native capture: AVFoundation on macOS,
  Media Foundation on Windows, and V4L2 through the bundled local FFmpeg
  runtime on Linux. Windows/Linux frames feed the native `wgpu` presenter;
  bounded current-frame mirroring remains available when native device opening
  fails or multiple cameras are selected.
- The camera-icon control saves the current primary renderer surface as a PNG
  directly to Desktop. The HTML Stats Overlay is outside that captured surface,
  and no save dialog is opened.

### Experimental MIDI Control

- Experimental native DIN MIDI control for an Evolution/M-Audio UC-33e
  connected through an iConnectivity mioXC.
- Four hardware pages for Visual, Audio, Presets, and Fine/User control, with
  all 9 faders, 24 rotary controllers, and 14 assignable buttons mapped.
- Numeric visual-preset slots from 1 through 128 with Enter, Previous, and Next.
- Soft takeover is enabled by default to prevent jumps after software preset
  changes.
- MIDI Learn overrides, connection monitoring, and automatic mioXC reconnection.
- Bounded full-bank SysEx capture, explicit Install/Restore, verification, and
  optional Ensure Profile on Connection.
- MIDI is restricted to visual parameters, audio-reactive settings, visual
  presets, and WTF mode. It cannot change media sources, Camera, Pop Out, or
  output displays.
- Current physical hardware validation covers macOS Apple Silicon with the
  UC-33e connected by DIN through a mioXC. Direct UC-33e USB is not supported,
  and Windows/Linux physical validation is not complete.

MIDI remains experimental. Automated mapping, safety, native transport, and
bounded SysEx tests pass. Ensure Profile on Connection stays disabled by default
and requires a manually captured and verified hardware profile.

### Desktop Packaging and Updates

- Built with Tauri v2.
- Local rendering works offline. The production Content Security Policy
  blocks arbitrary remote HTTP(S) connections from the webview.
- The app uses narrow Tauri capabilities split by window:
  - The main control window can open selected media and manage output.
  - The output window has a minimal command surface.
- The production app checks GitHub Releases metadata for signed updater packages once
  in the background whenever the production app opens. A current or offline
  check is silent; when a newer release exists, the top-bar Update control shows
  it. If upgrading from 0.9.6 or 0.9.7, see the
  [legacy updater recovery notes](#upgrading-from-096-or-097).
- The same Update control remains available for a manual recheck. Downloading,
  installation, and relaunch remain explicitly user initiated.
- The Reports control remains visible when no crash reports are pending so the
  `ask`, `always`, and `off` preference is always reachable. A pending count and
  warning state appear only after a bounded, sanitized report is captured.
  The same dialog can capture a manual current-state diagnostic with an optional
  problem description; it uses the existing bounded report schema and queue,
  not arbitrary application logs.
  Development bundles retain reports locally for review and keep Send disabled;
  only a release-mode build with the production bundle identifier may submit.
  Legacy unavailable-microphone reports are removed from the queue because a
  disconnected or absent input device is a normal hardware state.
- Public macOS artifacts are Developer ID signed, notarized, stapled, and
  Gatekeeper-validated. Current Windows artifacts are unsigned previews.
- Normal development commands use the visibly separate `ASCII VJ Remix Dev`
  app and `com.asciline.remix.dev` bundle identifier. Development builds cannot
  replace or inherit privacy grants from the production app.
- Internet access covers updates, reviewed production crash reports and
  [YouTube downloads](#youtube-queue) on request. User-enabled NDI
  discovery and video sharing use the LAN.
- Crash report submission goes through the Rust desktop layer to the
  `https://crash.dustwave.xyz` Cloudflare Worker relay. The webview does not get
  arbitrary HTTP capability and selected media is never uploaded. Renderer
  failures may attach a bounded, sanitized event summary with preset/backend
  state; local media diagnostics and arbitrary logs are not attached.

### Advanced and Development-Only Paths

The legacy ASCILINE stream path and the Rust/FFmpeg stream-session code are
development infrastructure. Stream mode, the Static/Streaming selector, the
connection label, and the buffer counter are not exposed in the normal Source
UI.

The initial hardware setup and complete controller map live in
[UC-33e and mioXC guide](MIDI_UC33E.md).

## System Requirements

These requirements are practical guidance for the current renderer, not a
contract. Higher grid sizes, multiple cameras, audio reactivity, and native
output windows all increase load.

### macOS

| Level | Requirement |
| --- | --- |
| Minimum | Apple M1 or newer, macOS 13 Ventura or newer, 16 GB RAM, Metal-capable GPU, 2 GB free disk space. Official macOS builds are Apple Silicon first. |
| Optimal | M1 Pro/Max, M2 Pro/Max, M3 Pro/Max, or newer; 16 GB RAM or more; macOS 14 Sonoma, macOS 15 Sequoia, or newer; external display/projector for Pop Out. |

Notes:

- The published 1.0.4 FFmpeg/ffprobe sidecars were built with a macOS 26
  minimum, so FFmpeg-dependent media paths do not meet the macOS 13 support
  target in that release. Version 1.0.5 corrects the build target; older-OS runtime
  acceptance remains tracked in [#30](https://github.com/aindaco1/ascii-vj-remix/issues/30).
- Intel Mac support is not the current release target. It may work from source
  if you build a compatible bundle yourself, but it is not the tested path.
- Camera, microphone, and audio capture require explicit macOS privacy grants.
- Public macOS release builds are Developer ID signed, notarized, stapled, and
  accepted by Gatekeeper. Local or test builds may require the normal macOS
  right-click Open or Open Anyway flow.

### Windows

| Level | Requirement |
| --- | --- |
| Minimum | Windows 10 22H2 or Windows 11, x64 CPU, WebView2 runtime, integrated GPU broadly comparable to Apple M1 graphics with D3D12 or WebGL2 support, 16 GB RAM, 2 GB free disk space. |
| Optimal | Windows 11, recent Intel/AMD/NVIDIA GPU with current drivers, 16 GB RAM or more, hardware media decode, dedicated output display. |

Notes:

- Most current Windows 10/11 systems already include WebView2. If an installer
  reports that WebView2 is missing, install the Microsoft WebView2 Runtime once.
- Single-camera Pop Out uses Windows Media Foundation capture and the D3D12
  native renderer when available, with the existing bounded mirror as a
  device/driver fallback. One native owner captures for both views, avoiding
  failed concurrent-open probes and device reacquisition on preset changes. It
  also supplies a downscaled, latest-frame binary JPEG feed to the existing
  WebGPU main renderer, avoiding camera contention and raw-RGBA serialization.
  Browser camera capture is restored after the native worker fully releases the
  device. Source switches settle ownership before starting the next preview.
- Native WASAPI system-audio loopback is not implemented. Current system/display
  audio behavior depends on the capture path exposed by the runtime; verify it
  on the target machine before a live session.

### Linux

| Level | Requirement |
| --- | --- |
| Minimum | Modern x86_64 Linux distribution, WebKitGTK 4.1 runtime, Mesa or vendor GPU drivers with WebGL2, 8 GB RAM, 2 GB free disk space. |
| Optimal | Ubuntu 24.04, Fedora 44, Arch, or comparable current distro; Wayland or well-configured X11; recent Mesa/NVIDIA drivers; Vulkan-capable GPU. |

Notes:

- Linux Tauri uses the system WebKitGTK stack, so GPU feature support varies by
  distribution, WebKitGTK version, and graphics driver.
- WebGL2 may be the practical Linux fallback even when WebGPU is not available.
- Single-camera Pop Out uses V4L2 capture through the bundled local FFmpeg
  runtime and Vulkan/GLES native rendering. Because many V4L2 devices are
  exclusive, the main camera preview pauses while native Pop Out is active and
  is restored when it closes.
- Native Linux camera/audio/output behavior varies by distribution and
  hardware; Ubuntu and Fedora package acceptance remains a physical test.

## Hardware Guidance

| Level | Hardware |
| --- | --- |
| Minimum | Apple M1-class or comparable 4-core-plus CPU/integrated GPU, 16 GB RAM, WebGL2/Metal/D3D12/Vulkan/GLES support, 1080p display, one camera or one local media source at a time. |
| Optimal | 8 or more performance cores, 16 to 32 GB RAM, Apple Silicon Pro/Max or a recent discrete GPU, hardware video decode, SSD storage, external display/projector, USB or HDMI capture hardware, class-compliant audio interface. |

For live camera work, the best upgrade is often not raw CPU. Use stable USB
cameras, direct USB ports or a powered hub, good lighting, and a machine on AC
power.

## Battery and Heat Warning

ASCII VJ Remix can be demanding. WebGPU/WebGL rendering, high column counts,
multiple cameras, audio analysis, and native output windows can keep the CPU,
GPU, camera, and media decoder active continuously.

On laptops:

- Expect higher battery drain than a normal media player.
- Use AC power for performances or long sessions.
- Lower columns, FPS, camera resolution, and jitter if the machine gets hot.
- Leave Advanced Density off for the performance-guarded range; high column
  counts can increase total cells sharply when auto rows are active.
- Close Pop Out when you do not need a second output surface.
- Prefer the built-in Demo Image or a single video when testing on battery.

## macOS Permissions and Entitlements

There are two different concepts:

- Entitlements are compiled into the app bundle by the developer. They declare
  what kinds of protected system resources the app may request.
- Privacy permissions are granted by you in macOS System Settings after the app
  asks for access.

ASCII VJ Remix currently includes these macOS entitlements and usage strings:

- Camera access for live camera rendering.
- Microphone/audio input access for audio-reactive visuals.
- Screen/audio capture usage descriptions for display or system audio capture.
- Local Network usage and NDI service discovery for explicitly enabled video sharing.

Public releases use `com.asciline.remix`. Local development builds use
`com.asciline.remix.dev` and appear as `ASCII VJ Remix Dev`, so rebuilding the
development app cannot disturb the public app's privacy grants.

### Grant Permissions in System Settings

1. Open System Settings.
2. Go to Privacy & Security.
3. Open Camera and enable ASCII VJ Remix.
4. Open Microphone and enable ASCII VJ Remix.
5. Open Screen & System Audio Recording, Screen Recording, or System Audio
   Recording, depending on your macOS version, and enable ASCII VJ Remix.
6. If using NDI, enable ASCII VJ Remix under Local Network when that category is
   available. Allow its traffic through the host/network firewall.
7. Restart the app after changing these permissions.

macOS may show permission names differently across releases. On newer macOS
versions, system-audio capture can appear as System Audio Recording or as part
of Screen & System Audio Recording.

### Reset macOS Permission Prompts

If permissions are stuck, quit the app and run:

```bash
tccutil reset Camera com.asciline.remix
tccutil reset Microphone com.asciline.remix
tccutil reset ScreenCapture com.asciline.remix
tccutil reset AudioCapture com.asciline.remix
```

Then reopen ASCII VJ Remix and try Camera or Audio Reactivity again. If
`AudioCapture` is not recognized on your macOS version, that reset command can
be ignored.

Permissions are tied to the bundle identifier and app signature. If you used an
older build named `ASCILINE Remix.app`, grant permissions again for
`ASCII VJ Remix.app`.

If permissions are requested after every rebuild, make sure there is no
ad-hoc test build named `~/Applications/ASCII VJ Remix.app`. Keep the public app
at `/Applications/ASCII VJ Remix.app`; current development tooling installs only
`~/Applications/ASCII VJ Remix Dev.app` and requires a stable local signing
identity before launching a permission-sensitive build.

### Verify Entitlements on macOS

Advanced users can inspect the installed app:

```bash
codesign -d --entitlements :- "/Applications/ASCII VJ Remix.app"
plutil -p "/Applications/ASCII VJ Remix.app/Contents/Info.plist" | grep UsageDescription
```

Do not manually edit the app bundle to add entitlements. Reinstall a properly
signed build instead. Editing the bundle breaks the signature.

## Privacy and Offline Behavior

ASCII VJ Remix is designed to be local-first.

- Local media files stay on your machine. Camera and rendered frames remain local
  unless you explicitly enable video sharing.
- NDI sends rendered video to network receivers; Syphon shares it with apps on
  this Mac. Live connections and sharing outputs start off on each launch.
- Audio analysis is local.
- The production app performs one bounded release-metadata check for signed
  updater packages at launch. That request contains no media, camera, audio,
  preset, MIDI, crash-report, or local-path data, and a network failure does not
  block app startup. As with any request to GitHub, ordinary connection metadata
  is visible to the network service.
- The packaged app does not download renderer assets, fonts, codecs, models, or
  media providers at runtime.
- Loading a link in the [YouTube queue](#youtube-queue) sends the requested
  IDs and normal connection information to YouTube and its media servers.
  The helper uses no browser cookies or account.
- **Copy as ASCII text** writes a single plain-text frame to your system
  clipboard. The app never reads your clipboard.
- Only production builds can send reviewed crash reports. Reports exclude
  local media diagnostics and arbitrary logs. Renderer failures include
  only bounded, sanitized preset/backend events so users can
  review and send enough context to diagnose a fallback.
- Custom desktop file access is session-scoped. If the app says a custom file
  needs access after restart, reselect the file.

See [Security](SECURITY.md) for the full local media, permission,
updater, Tauri capability, and FFmpeg sidecar security model.

## Troubleshooting

### Linux NDI sources do not appear

NDI requires `libavahi-common.so.3`, `libavahi-client.so.3` and a running Avahi
service on Linux. The deb/rpm packages declare these dependencies; AppImage
users install them through their distribution. On Ubuntu/Debian:

```bash
sudo apt install avahi-daemon libavahi-client3 libavahi-common3
sudo systemctl enable --now avahi-daemon
```

On Fedora, install `avahi` and `avahi-libs`, then start `avahi-daemon`. Refresh
the Video I/O source list. If it stays empty, confirm the sender is active on
the same LAN and that the firewall permits discovery and video traffic. See the
[NDI platform requirements](https://docs.ndi.video/all/developing-with-ndi/sdk/platform-considerations).

### Camera says blocked or denied

- Confirm the app is in `/Applications` or `~/Applications`.
- Check System Settings -> Privacy & Security -> Camera.
- Reset Camera permission with `tccutil reset Camera com.asciline.remix`.
- Restart the app.
- Try another camera app to confirm the device is not already locked.

### Microphone or audio input does not start

- Check System Settings -> Privacy & Security -> Microphone.
- Reset with `tccutil reset Microphone com.asciline.remix`.
- Restart the app.
- Select a concrete input device from Audio Reactivity.

### Display or system audio has no audio

Display capture can expose video without an audio track, especially for
app/window capture on macOS. Use System Audio where available. Native Core
Audio Tap capture is not implemented in the current release.

### A preset does not load or changes renderer on Windows

The app automatically retries failed WebGPU/WebGL2 renderer creation with the
Canvas compatibility renderer, including during live preset changes. Because
Windows WebView2 previously forced every glyph preset to Canvas2D, an Auto
preset should now resolve to WebGPU when available or WebGL2 when WebGPU cannot
initialize. Open Stats Overlay to see the resolved backend. If only a small
subset of presets is accelerated, or a GPU preset is blank, open the persistent
Reports control to review and send the bounded renderer diagnostic; it contains
preset/backend state and recent renderer events, never selected media or an
unrestricted log file. Canvas2D can still be selected manually while the GPU
path is diagnosed.

### Pop Out is slow or fails to open

- On macOS, make sure a display is awake, then reopen Pop Out.
- Lower the column count to reduce rendering work. Lowering Target FPS can
  also ease the load from the preview.
- Close other GPU-heavy apps.
- Use AC power on laptops.
- Try a direct external display connection instead of a wireless display.
- For a single camera on Windows/Linux, capture a manual report while Pop Out
  is open. `cameraFallbackActive: false` confirms the native capture path;
  mirror timing, accepted FPS, and the native-open failure reason are included
  when fallback is active.

### Video format does not play

The desktop app retries the bundled demo and selected videos through its local
FFmpeg decoder when the platform webview rejects them. If a file still does not
play, verify it with a common MP4/H.264 or VP8/WebM encoding; corrupt or unusual
container/codec combinations can remain unsupported.

### Update download fails

If Update reports **Install failed** during a download, the current installation
remains usable. Downloads have a five-minute limit, so a slow connection can
exceed it. Retry on a stable connection, or download the installer from
[GitHub Releases](https://github.com/aindaco1/ascii-vj-remix/releases/latest)
and follow the [install guide](../README.md#install-guide). Do not disable
signature checks or macOS security protections.

### Upgrading from 0.9.6 or 0.9.7

These versions shipped without the main-window capability used by the updater
availability gate, so their Update control can flash and then disappear. The
0.9.8 notarized DMG was the manual recovery release. Install a newer public DMG
manually using the [install guide](../README.md#install-guide) if the Update
control is unavailable; see the [Changelog](../CHANGELOG.md) for that fix.

## Spatial visuals and trails (1.1.0)

All built-in presets start with **Space / Motion → Visual mode → Flat media**,
including Ashen Ruins. They apply their color, glyph or solid-cell treatment
directly to your input. Ashen Ruins starts as a pale monochrome, solid-cell look.
The eleven new presets remain available; their camera and scene settings are
loaded but only take effect when you choose a spatial Visual mode manually.
Reselecting a built-in preset restores Flat Media. Saved custom presets retain
their chosen mode, and existing saved settings are not migrated.
Version 1.1.0 is available in [GitHub Releases](https://github.com/aindaco1/ascii-vj-remix/releases/tag/v1.1.0)
and through the production in-app updater. See the
[release record](releases/RELEASE_1.1.0.md#published-artifacts-and-acceptance)
for installer/updater validation and remaining physical-platform checks.

| Preset | Optional Visual mode | Scene after opting in |
| --- | --- | --- |
| Neon Night Drive | City streets | Fast, low street weave, tall buildings, wet streets and rain |
| Media Corridor | Media corridor | Narrow, symmetric screen tunnel, wide lens and block glyphs |
| Wet Coast | Wet coast | Slow waterfront view, open water, short shoreline buildings and Braille texture |
| Neon Cathedral | Vaulted hall | Upward-looking nave with tall columns, a pitched roof and fine glyphs |
| Orbital Chamber | Orbitals | Media-colored sphere and rotating tilted ring |
| Ashen Ruins | Recursive ruins | Monochrome architecture, open passages and pale distance fog |
| Fractal Dive | Mandelbrot dive | Rotating Mandelbrot zoom with source-driven color and contour distortion |
| Mandelbulb Bloom | Mandelbulb | Orbiting organic fractal with Braille surface texture |
| Mandelbox Passage | Mandelbox | Recursive cube forms and folded architecture |
| Edge Etching | Flat media | Directional line glyphs on strong image edges |
| Phosphor Echo | Flat media | Decaying trails with gentle zoom and rotation |

**Travel speed** is signed: negative values reverse motion. **Freeze scene**
stops the scene clock and echo decay/motion; the selected video and audio keep
running. **Route position** adds an offset. **Reset scene / trails** returns
the camera clock and offset to their origin and clears stored trails. Forward
travel wraps through a repeating world; Street weave moves within the clear
road, and Look around / orbit rotates the travelling view or circles the orbital objects.
**Camera tilt** looks up or down; Relief uses an elevated camera above its terrain. These are constrained
camera routes, not free flight or an editable world.

**Media amount** blends the selected source into surfaces. The optional scene
recipes use 80–95% so your input drives their appearance. Zero uses procedural
materials. Wall images occupy larger 8×4-unit panels; roofs and ceilings also
use the source, and Orbital Chamber includes it behind the foreground shapes. **Surface framing** controls repeat, fit or crop within surface
tiles. The existing source picker, camera mirroring and playback controls still
own media. Previously saved/custom settings keep their values; reselect a
related preset and then enable its spatial Visual mode to load its scene recipe.
Changing a visual preset does not select a new source or restart it.

**Fractal zoom**, **Fractal detail** and **Fractal shape** appear when you enable one of the four fractal modes. Zoom changes scale; Detail changes the bounded iteration count; Shape changes carving, bulb power, box folding or media-driven contour distortion. Travel speed, freeze, camera controls and media blending remain live and editable. Ashen Ruins, Fractal Dive and Mandelbox Passage use solid cells; turn Glyph mode on and Solid mode off for ASCII texture. The removed Brightness Relief preset remains available as a visual mode for existing custom looks.

**Material glyphs** distinguishes surfaces, water, windows and sky. It reserves
eight of the 96 glyph slots. As Media amount rises, its glyph override fades
so the source brightness and shapes remain legible. Disable it and set Edge glyphs to zero to use the
entire custom ramp unchanged. Edge glyphs works on flat media and chooses
horizontal, vertical or diagonal strokes with hysteresis near its threshold.
Palette cycling continues to use stable base luminance for ordinary glyphs.

**Phosphor / echo**, **Trail half-life**, **Echo zoom** and **Echo rotation**
work on flat and spatial modes. Long trails can hide fine details. History is
cleared when Bright output, the source, grid, scene, seed, route offset, palette or glyph layout
changes, and when a render gap exceeds one second. Native structural crossfades
also clear history. Floating-point history prevents dim trails from getting
stuck; older WebGL2 devices without floating-point render attachments use a
faster-decaying byte fallback.

Existing audio settings add restrained bass movement to field of view and
camera height, presence to light, beat accents to glow and treble to wet
shimmer. These use the existing sensitivity, per-feature amounts and density
dampening. MIDI Learn includes the spatial sliders/selectors, Freeze Scene and
Reset Scene and Trails actions; it does not add source or camera actions.

Spatial controls apply to local image/video/camera rendering, including camera
composites. The legacy server-stream renderer keeps its existing behavior.
WebGPU, WebGL2 and native wgpu render locally. Explicit Canvas retains the
existing software density limit and uses the output mirror for spatial Pop Out.
If a native GPU presenter is unavailable, choose Canvas for that fallback.
Normal and Advanced density limits have not changed. Relief, orbitals, wet
reflections and dense scenes can require more GPU time; reduce Columns before
raising other limits. Physical M1/16 GB and Windows/Linux acceptance is still
pending for this release.


## Fractal Accents

The six new looks keep your selected media in Flat Media and add small fractal
textures. Selecting them preserves source playback and your global Subtle Limit.

| Preset | Accent |
| --- | --- |
| Threadlight | Fine orbit-trap threads along edges, with Braille texture |
| Silver Etching | Quiet monochrome contour engraving in midtones |
| Contour Silk | Soft angular bands across quieter solid-cell areas |
| Julia Glass | Small, edge-protected distortions in solid cells |
| Chromatic Undertow | Color currents with a tonal response in monochrome and glyph looks |
| Phosphor Lace | Fractal attenuation of short moving-source trails |

Open **Fractal Accents** to adjust **Fractal amount**, **Coverage**, **Placement**,
**Texture scale**, **Drift** and **Audio accent**. Amount controls intensity;
Coverage changes how much of the image receives it. Placement selects Edges,
Midtones, Quiet areas or Trails. Trails uses your Phosphor / echo settings,
or supplies a short echo when that control is zero; it is clearest with a moving
source. Select **Off**, or set Amount or Coverage to zero, to bypass the accent.
Accents work over every preset and optional spatial/fractal Visual mode. Their
color and glyph-density changes also show in fixed-color and monochrome looks.

Switching ordinary built-in presets keeps your current accent settings, including
Off. Selecting one of the six accent presets loads its recipe. Saved custom
presets restore their own accent settings.

WTF independently adds an accent to 65% of its targets, choosing among all six
recipes and varying amount, coverage, scale, drift, audio response and variation.
The remaining 35% switch accents off. This works with both flat and scene targets;
WTF preserves your global Subtle Limit.

**Subtle Limit** starts enabled globally. It caps the accent's brightness,
color and displacement changes even when a slider, audio or MIDI asks for
more. Turning it off allows stronger treatments. Your choice persists across
presets and launches; saved presets do not change it. Other color and audio
controls retain their normal range.

**Variation** selects one of six curated Julia fields. **Another variation**
cycles them while keeping the rest of your look. Drift uses the existing
scene clock; **Freeze scene**, **Travel speed** and **Reset scene / trails**
remain available under Space / Motion. Audio accent adds a restrained
presence-driven accent when Audio Reactivity is running. The controls and
Another variation are available through MIDI Learn.

The accents share WebGPU, WebGL2, native Pop Out and the existing bounded
Canvas fallback. No additional files, downloads or online service are needed.
