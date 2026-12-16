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

## Included notices and source inputs

Deno's dependency catalog covers the 1,047 registry packages pinned in the
2.9.9 lockfile. This includes build-only and platform-specific crates.
596 distinct texts are stored once. Of 108 archives without a standalone
notice, 63 now include notices from the repository at the crate revision.
For 45 others the catalog supplies SPDX license terms and available author
metadata and copyright statements. Verify the original attributions for
these entries before distribution. Search for /spdx/license-list-data/ in
the catalog to locate them. See the upstream issue
https://github.com/denoland/deno/issues/13515. Additional texts accompany
V8 15.8.62.23, TypeScript 6.0.3, the Node declarations and Undici.

The separate EJS 0.9.0 solver uses the Unlicense. The archive includes its
tagged source, the Windows PyInstaller build recipe and CPython and OpenSSL
sources matched to the observed helper binaries. The Mac build uses Python
3.15.2 and OpenSSL 3.5.9. Windows and Linux use Python 3.14.11 and OpenSSL
3.5.10. The archive includes curl-impersonate 2.3.1 and its patches, pinned
by curl_cffi 0.17.0, plus nine sources matched against the superbuild SHA-256
values. See curl-Notices.txt. Verify that the native libraries in each
executable match these inputs and check the remaining interpreter libraries
and build environments before relying on these archives.

Windows installers include Microsoft's Evergreen WebView2 Runtime installer.
Microsoft's separate terms apply to that runtime.
https://developer.microsoft.com/en-us/microsoft-edge/webview2/
