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
The Unicode notices cover deno_core_icudata 0.77.0 (ICU 77 data) and
rusty_v8 158.0.0 (ICU 78.2). See Deno-ICU77-LICENSE.txt and
Deno-V8-ICU78-LICENSE.txt.
https://github.com/unicode-org/icu/blob/release-77-1/LICENSE
https://chromium.googlesource.com/chromium/deps/icu/+/2a51536dfb3b448bdf3dae70c782ea2879c90904/LICENSE

The separate EJS 0.9.0 solver uses the Unlicense. The archive includes its
tagged source, the Windows PyInstaller build recipe and CPython and OpenSSL
sources matched to the observed helper binaries. The Mac build uses Python
3.15.2 and OpenSSL 3.5.9. Windows and Linux use Python 3.14.11 and OpenSSL
3.5.10. The archive includes curl-impersonate 2.3.1 and its patches, pinned
by curl_cffi 0.17.0, plus nine sources matched against the superbuild SHA-256
values. See curl-Notices.txt. All three helpers contain the libcurl
8.23.0-IMPERSONATE version string.

## Platform build inputs

The upstream build record is https://github.com/yt-dlp/yt-dlp/actions/runs/49043063170.
The source archive contains build/third_party/youtube/inputs.json.

The wheel-review.tsv file in the same directory maps 144 native files
to 21 Python wheels identified from the three upstream jobs. Wheel hashes
match the tagged requirements. The comparison used complete files on
Windows and Linux and the __TEXT,__text section for both architectures
of each universal Mac library, where signing changes file hashes.
See yt-dlp-THIRD_PARTY_LICENSES.txt and yt-dlp-cryptography-LICENSE.txt.

* On macOS, the SQLite 3.53.4 and XZ 5.2.3 versions match the extension
  modules. The inputs include those archives and mpdecimal 4.0.1 from
  CPython's Mac/BuildScript/build-installer.py. Zstandard 1.5.7 is also
  present in the curl sources.
* On Linux, the 14 standalone runtime libraries match the upstream image
  ghcr.io/yt-dlp/manylinux2014_x86_64-shared@sha256:54135a7ea293f6884a67e524c5819708c5fb548623023c981d80979f65c33f81
  byte for byte. See build/third_party/youtube/linux-runtime.tsv for the
  library hashes and source filenames. The archive includes the manylinux
  recipe, eight CentOS source RPMs and the Python, SQLite, mpdecimal,
  Zstandard and OpenSSL inputs. See yt-dlp-manylinux-LICENSE.txt.
  The cryptography 51.0.1 wheel embeds a separate OpenSSL 4.1.1. The Linux
  CFFI 2.1.1 build links libffi 3.4.6 statically. The Linux archive includes
  both sources, the two wheel workflows and all 33 registry packages from
  the cryptography Cargo.lock. See yt-dlp-Linux-Wheels.txt for notices.
* On Windows, the source archive includes CPython's PCbuild dependencies
  from python/cpython-source-deps. SQLite 3.50.4 matches the DLL.
  The upstream executable also contains Microsoft Visual C++ runtime and
  Universal CRT files. Check redistribution rights for the included
  Microsoft binaries before publishing.
  https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files

Windows installers include Microsoft's Evergreen WebView2 Runtime installer.
Microsoft's separate terms apply to that runtime.
https://developer.microsoft.com/en-us/microsoft-edge/webview2/

Before distribution, verify the build inputs for statically linked code
inside the wheels, remaining third-party notices and runtime redistribution
rights. These checks are separate from service permissions.
