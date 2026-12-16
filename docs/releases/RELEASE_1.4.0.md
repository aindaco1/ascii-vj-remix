# 1.4.0 interactive 3D and playback

**Unreleased candidate, December 15, 2026.** The published version remains
[1.3.4](RELEASE_1.3.4.md). The [changelog](../../CHANGELOG.md) and
[user guide](../USER_GUIDE.md#interactive-3d-cells) cover the new controls.

## Publication hold

Keep the release PR in draft. The release-version check refuses to emit
GitHub tag and deployment outputs for 1.4.0. Remove that hold only after
all of the following have been recorded for the candidate.

- Confirm permission for automated retrieval and use under
  [YouTube’s terms](https://www.youtube.com/static?template=terms), including
  any applicable rights-holder permissions. Do not rely on clip ownership alone.
- Close the [helper redistribution review](../../third_party/youtube/NOTICE.md),
  including the precise embedded interpreter, native libraries, build inputs,
  solver components and Deno dependencies. Verify complete corresponding
  source and notices beside every deliverable.
- Validate the installed app on clean Apple silicon, Windows x64 and Linux x64
  machines without installing extra tools or codecs. Include authorized live
  links, audio, pause/resume, queue advance, cancellation and Pop Out.
- Verify the final signed assets, notarization, clean installs and updates
  from 1.3.4. Confirm production identifiers and updater feeds separately
  from Dev and temporary-key results.

## Bundled YouTube candidates

This branch replaces the original Studio handoff with an experimental
[YouTube queue](../USER_GUIDE.md#youtube-queue). It bundles yt-dlp and Deno,
prepares one upcoming clip and reuses the local media pipeline. The held
release workflow stages the tools before packaging and checks their hashes
in the installers and updater archives. No public build includes the queue.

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
by the bundled Dev queue above.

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

## Before publishing

- Verify Desktop CI on the candidate, including Windows and Linux installer
  packages. Check physical clipboard behavior, touch gestures and the selected
  source workflow separately. Device and platform follow-ups remain on the
  [roadmap](../ROADMAP.md#distribution-and-platform-validation).
- Keep the branch in draft pending release approval. Once the hold is removed, merging the version
  change triggers [automatic publication](../RELEASING.md#release-workflow).
  Verify the final tag, signing, notarization, notices, sources, downloads,
  manifests and 1.3.4 → 1.4.0 updates against published assets. Windows
  installers retain unsigned-preview status.

## Rollback

Turn 3D touch off to restore normal presentation immediately. To revert the
candidate, quit Dev and launch the installed 1.3.4 app. Presets need no
migration.
