# 1.4.0 interactive 3D and playback

[Published December 16, 2026](https://github.com/aindaco1/ascii-vj-remix/releases/tag/v1.4.0).
See the [changelog](../../CHANGELOG.md) and the
[user guide](../USER_GUIDE.md#interactive-3d-cells) for controls.

## Bundled YouTube queue

The [YouTube queue](../USER_GUIDE.md#youtube-queue) accepts a video,
playlist or channel link, prepares one upcoming clip and reuses the
local media pipeline. All three packages include yt-dlp, Deno and the
solver, FFmpeg and FFprobe. Windows uses an isolated MinGW Python runtime
and the yt-dlp zip application. The other platforms use the upstream
PyInstaller builds. See [component sources and notices](../../third_party/youtube/NOTICE.md).

Only use the queue when [YouTube's terms](https://www.youtube.com/static?template=terms)
permit automated access and downloads and you have the necessary rights
to use the recording. Bundling the tools confers no service permissions.
Live playback was checked manually by the maintainer before the Windows
interpreter change. Installer tests use offline fixtures, including
audio and playlist data. They cannot establish service availability.

## Validation

The Windows renderer compiles the ordinary media path separately from
procedural scenes. On GitHub's hosted Windows runners, the first Pop Out
frame took 1.06 seconds from an MSI install and 0.81 seconds from NSIS,
down from 8.57 and 9.44 seconds. Reopening took 0.38 and 0.71 seconds,
down from 2.92 and 3.05 seconds. These are single runs on the same runner
image, before the Windows helper replacement. See the
[baseline](https://github.com/aindaco1/ascii-vj-remix/actions/runs/49699373928)
and [renderer checks](https://github.com/aindaco1/ascii-vj-remix/actions/runs/49713385863).
The [MSYS2 package run](https://github.com/aindaco1/ascii-vj-remix/actions/runs/49715732039/job/153146858747)
measured 0.95 and 0.94 seconds to open, then 0.19 and 0.29 seconds to reopen.
Performance varies by graphics driver and hardware.

The private Apple silicon rehearsal used the production app identifier,
Developer ID signing and a temporary updater key. Both the mounted DMG and
the updater archive passed helper and license checks. A copy installed in
an isolated folder opened Pop Out twice and passed the offline media test.
This rehearsal did not submit anything for notarization or update 1.3.4.

The signed Dev app passed strict signature and bundled helper checks. A
104-entry offline fixture returned the first 100 items in order. A separate
test bundle fed local media to the same native commands. It played the first
recording during the second download, reused the cached file, verified it
with FFprobe and cleared the cache while protecting playback. Browser tests
covered automatic advance, shuffle, wrap, retry and cancellation. These
checks did not contact YouTube.

The playback revision adds loading feedback and video controls. A disposable
Mac build measured an AAC test signal in the player before and after a pause
with native Pop Out open. A portrait test clip retained its full border in
the preview and browser Pop Out. Hardware GPU readback checked all four
edges for both portrait and landscape frames. Physical speakers and an
external projector were outside these checks.

## Original candidate scope

The [ASCILINE review](https://github.com/YusufB5/ASCILINE/compare/c51cf49d566b051f010d2d3f590af31793ece55b...f9d9e5e52f94a667fef34e3d273b852c77e220ed)
informed independent implementations of clip draining, [glyph copy](https://github.com/YusufB5/ASCILINE/pull/74)
and [3D interaction](https://github.com/YusufB5/ASCILINE/pull/86). This
candidate keeps Remix's existing license, renderers, preset catalog and
offline playback. The original Studio export experiment has been superseded
by the bundled queue above.

## Original candidate evidence

| Area | Local checks |
| --- | --- |
| Release preparation | Synchronized 1.4.0 manifests, public signing configuration preflight, pinned FFmpeg and native video runtime checks. |
| Playback | Controlled 1–6 frame clips, loop and stop, 60 → 30 → 60 FPS, late session responses, ordered ZLIB/RAW/DELTA and bounded queue recovery. Media pipeline and native batch checks passed. |
| Preview and Pop Out | Six distinct effect frames, recovery and return to flat on WebGL2, WebGPU, Canvas and native wgpu. Browser checks cover pointer, keyboard, camera, Freeze, Reset and the native payload. Both hardware GPU readback tests passed on Apple silicon. |
| Text | Real glyph and coverage reads across the three preview paths. Clipboard success and rejection were simulated. The fallback dialog, Unicode, transparency and transition guards passed. |
| Studio | Validated URLs and native command boundaries. A browser fixture simulated OS launch and file selection and verified local playback, errors and cancellation without an account. |

In a disposable Mac Dev bundle, a 240-frame FFV1 MKV took the bundled
FFmpeg path through native IPC. The test substituted a vetted demo resource
and forced fallback, bypassing the native file picker. With Target FPS
changing 60 → 30 → 60 and Edge Etching applied, the source stayed live and
showed frame 239 before returning to zero. On the second pass with looping
off, the preview held frame 239 at 4.034 seconds with Pop Out open. The
continuous-feed benchmark correctly flagged the subsequent intentional
stop. A separate 24-second fixture passed, averaging 58.3 incoming frames
and 60.0 presentations per second while Pop Out was measured.

The optimized Mac preset sweep showed visible output on all 96 presets
(68 WebGPU and 28 Canvas). On an M1 Max with 640 columns, the preview
averaged 38.6 FPS with 3D off and 39.0 FPS with Ripple. Pop Out presented
at 60.1 and 60.0 FPS respectively. Blast with rotating tiles at 280
columns also passed all seven transitions. These are single-machine observations.
The WebGPU browser tests use an offscreen target. Local development builds
use the Dev identifier. Check the [test matrix](../TESTING.md#14-playback-copy-and-3d-checks)
for reproduction steps.

The initial Linux packaging check rejected a changed tool checksum. The
[packaging pin](../../third_party/appimage-runtime/README.md) now matches
the upstream December 1 build. The source-built runtime, launcher and
byte comparison rules are unchanged.

The first clean Ubuntu install exposed a missing ALSA dependency. The
Debian and RPM package metadata now declare the audio runtime. Installer
tests check the installed application for missing libraries and exercise
the bundled tools with an empty command search path.

## Published packages and updates

The [release PR](https://github.com/aindaco1/ascii-vj-remix/pull/64) and
[merged commit](https://github.com/aindaco1/ascii-vj-remix/actions/runs/49731298144)
had identical trees and passed all four Desktop jobs. In the
[final PR run](https://github.com/aindaco1/ascii-vj-remix/actions/runs/49721160551),
Windows Pop Out reached the first frame in 1,063 ms from an MSI installation
and 744 ms from NSIS. Reopening took 331 and 380 ms. The AppImage, Debian
and RPM packages passed offline playback checks. Clean Ubuntu and Fedora
installs resolved the bundled tools without a system search path.

All 15 [production jobs](https://github.com/aindaco1/ascii-vj-remix/actions/runs/49733710505)
passed after a retry recovered the pinned Ubuntu ICU source. The Mac,
Windows and Linux tests downloaded the public release and updated from
1.3.4. Windows installers remain unsigned previews.

Independent downloads matched the [sizes and SHA-256 digests](evidence/1.4.0-publication.json)
for all 22 public files. All four source archives matched their manifests.
The public feed contained nine platform entries and six signed packages.
Each signature verified against the app's updater key. A redundant standalone
copy of the Mac helper's internal Python ZIP was removed from the release
after a byte comparison with the signed app. All installer and updater
files retained their original hashes.

A disposable copy of 1.3.4 on Apple silicon downloaded and installed
157,873,112 bytes through the public feed. Gatekeeper accepted the updated
app. Its designated requirement matched the notarized DMG. The installed
queue passed the offline media test. Pop Out requires an active display
on this Mac. The display link was unavailable while the display slept,
then both openings passed after wake and again on a repeat run.

## Rollback

Turn 3D touch off to restore normal presentation immediately. To revert the
release, quit Remix and reinstall [1.3.4](RELEASE_1.3.4.md). Presets need no
migration.
