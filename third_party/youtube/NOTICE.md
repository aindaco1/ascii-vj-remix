# YouTube queue components

These tools accompany the internal YouTube build only. They run as separate
programs. Their original licenses apply independently of Remix's license,
advertising restriction, update policy and support terms.

* yt-dlp 2026.12.12 core is under the Unlicense. The combined PyInstaller
  executables are GPL version 3 or later. See yt-dlp-LICENSE.txt, GPL-3.0.txt
  and yt-dlp-THIRD_PARTY_LICENSES.txt for Python, Mutagen, certifi, the JS
  solver dependencies and other component terms. The solver is bundled.
  https://github.com/yt-dlp/yt-dlp/tree/2026.12.12
* Deno 2.9.9 runs the bundled solver. See Deno-LICENSE.md for the MIT license.
  https://github.com/denoland/deno/tree/v2.9.9
* FFmpeg and FFprobe use the same LGPL builds, notices and build inputs as
  local media. See FFmpeg-NOTICE.md.

Remix packages the upstream programs with platform-specific names and signs
nested code on macOS. The helper input manifest identifies the upstream
downloads. The candidate source archive includes the upstream yt-dlp release,
build tree, Python source distributions pinned by that tree and Deno tree.
This is an internal review set. Verification of embedded native components,
complete corresponding source and redistribution terms remains open.
Upstream offers do not replace the distributor's obligations.

These component licenses grant no permission to access a service, download
a recording or use another person's work. See https://www.youtube.com/t/terms.
