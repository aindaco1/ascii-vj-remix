# Release and Updater Guide

This guide owns the reusable packaging, signing, publication, and updater
procedure for maintainers. Run commands from the repository root. Use
[Testing](TESTING.md#release-and-updater) to select validation checks and
[Security](SECURITY.md#release-security-posture) for the release security model.

Version-specific decisions and evidence are kept in
[release records](releases/README.md). They are historical snapshots, not the
current release procedure.

## Distribution notices and corresponding source

The consumer owns distribution obligations. `scripts/stage_distribution_licenses.mjs`
is the single staging owner; its generated `resources/licenses` collection is
bundled and exposed by the offline **Software licenses** panel. The desktop
reader opens only that fixed document, including notices added during Linux
packaging; it is not a general filesystem reader. The iframe has no script or
IPC permissions. Component terms are independent of paid update/support status.
Its bundled stylesheet works under the production CSP; do not replace it with
inline styles or relax the app's security policy for this document.

`npm run licenses:stage` collects original app, font, native, Platform and locked
dependency notices before compilation. It takes a conservative resolved-source
superset, including build dependencies, rather than claiming a minimized SBOM.
`npm run licenses:sources` also creates a per-version/per-platform source tarball
and SHA-256 record in `.compliance/artifacts`. Complete registry sources include
MPL files and original notices; FFmpeg's exact pinned source archive, configure
record and rebuild inputs accompany its sidecars and the source tarball. Sources
are generated from actual installed locks, not guessed upstream `main` archives.

Release sequence:

1. Stage NDI/Syphon, build FFmpeg from its pinned source and install locked npm/
   Cargo dependencies. Stage dependency notices before compiling the app.
2. In the packaging job, create the corresponding source archive, then bundle.
3. On Linux, capture exact installed distro source packages and full notices
   for bundled libraries, reviewed AppImage runtime source/build inputs, and
   launcher scripts; refresh notices and rebundle. Build the runtime and stage
   pinned tools with `node scripts/stage_appimage_runtime.mjs`, then set
   `LDAI_RUNTIME_FILE` to its absolute output path for both bundles. See the
   [source/build contract](../third_party/appimage-runtime/README.md). The shared
   verifier fails if the packaged runtime or corresponding sources change.
4. `npm run check:distribution` extracts every expected installer/updater format,
   checks notice bytes against the staging manifest, detects lock drift and
   unknown AppImage libraries, and verifies source archive digests, release
   identity and extracted manifests. Only verified source archives are copied
   into release assets. `--sources-only` validates source archives locally.
5. Publish sources beside the corresponding release, verify their actual URLs
   and hashes, and retain accessible sources independently of subscription
   status. Existing publication/signature/install gates still apply. A local
   path or generated `SOURCES.md` URL is not proof of public availability.

Do not commit generated source archives or license collections. Preserve the
original root anti-advertisement license. Demo/test footage is public domain by
the publisher's [recorded attestation](../media/PUBLIC-DOMAIN.md). The user chose
to retain VCR OSD Mono pending redistribution evidence; its author statement is
preserved, but paid-release clearance remains pending. NDI's component-specific
terms must not restrict FFmpeg/MPL/other component rights.

November 4 local evidence: offline build and legal-panel browser smoke; 732
notice files and FFmpeg source manifest verified inside an ad-hoc signed macOS
development app; Rust tests passed. This is not notarized release, installation,
Windows/Linux or paid-update acceptance. The initial release audit and remaining
rights review are in [paid distribution review](proposals/paid-distribution-review.md).

## Evidence and Release Records

Record the exact version, commit or tag, artifact filename/hash, and tested
platform when collecting release evidence. Keep these stages distinct:

1. Source metadata and local checks.
2. CI jobs for the exact candidate or tagged commit.
3. Packaged artifacts, signing, and published bytes.
4. Installed-app and updater acceptance against those artifacts.
5. Physical hardware and manual interaction results.

A successful build or publication does not establish physical-platform
acceptance. Record an owner-approved deferral with its scope; link the remaining
check from [Testing](TESTING.md#hardware-and-platform-checks) and the
[Roadmap](ROADMAP.md#distribution-and-platform-validation).

Create version-specific records under `docs/releases/`, identify the evidence
stage and date, and add them to the [release index](releases/README.md). Preserve
recorded pending rows as historical evidence; do not silently mark them passed
because a later release shipped. Durable product behavior belongs in the user
and architecture guides, and release history belongs in the
[Changelog](../CHANGELOG.md).

## Release Workflow

ASCII VJ Remix desktop builds must remain standalone at runtime. The Tauri
updater is an intentional online path: the production app invokes it once in
the background at launch and when the user requests a manual recheck. A current
or failed launch check stays silent. Downloading, installation, and relaunch
remain explicit user actions through the existing Update control.

Releases are published by `.github/workflows/release-desktop.yml`. The release
matrix builds macOS, Windows, and Linux artifacts, verifies them, writes updater
manifest fragments, merges those fragments into `latest.json`, and uploads
installers, updater packages, signatures, and `latest.json` to GitHub Releases.
The workflow builds from the requested `v*` tag so release artifacts match the
tagged source, not whatever happens to be at `main` later.

`.github/workflows/auto-version-release.yml` automates the common release path.
When `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`,
`src-tauri/tauri.conf.json`, or `CHANGELOG.md` changes on `main`, it validates
that the app versions match with `npm run release:version:check`, creates
`vX.Y.Z` when that tag does not already exist, and dispatches the desktop
release workflow with that tag. If the tag already exists, it skips release
dispatch so repeated pushes do not overwrite a published version accidentally.

## Preparing a Candidate Without Publishing

Synchronize the version in `package.json`, both root entries of
`package-lock.json`, `src-tauri/Cargo.toml`, the app entry of `Cargo.lock`, and
`src-tauri/tauri.conf.json`. Add an unreleased version section to the Changelog
and a release record with the tested matrix and open gates. Run
`npm run release:version:check`, `npm run release:secrets:check:public`, stage the
native runtimes, then run `npm run check:release` and the change-specific checks.

Push a feature/release branch and open a draft pull request to run Desktop CI
and generate the Windows/Linux development installers. Keep the PR in draft
until release-blocking checks pass or the owner records a specific deferral.
Merging a version change to `main` is the production trigger: after exact-main
Desktop CI passes, automation creates the tag and publishes the release. A
preparation request alone does not call for merging, tagging or dispatching the
publishing workflow. Record public signing, installer and updater evidence only
after those stages actually run.

Release branches exercise the [bundled queue](releases/RELEASE_1.4.0.md#bundled-youtube-queue)
on disposable CI runners. Installer uploads stay disabled during these tests.
Keep `ASCILINE_YOUTUBE_RELEASE=1` set for both the production Rust build and
packaging. Verify the platform source archives alongside the installers.
When updating Windows Python, verify the signed MSYS2 binary and source
packages, compare the PKGBUILD digest with each package's .BUILDINFO,
then update the file inventory, hashes and licenses together. Keep the
Windows system CRT out of the bundle.

To refresh the Deno notice catalog, extract the pinned Deno archive and run
`python3 scripts/collect_deno_notices.py PATH_TO_Cargo.lock CACHE_DIR third_party/youtube/Deno-Dependencies.txt.gz`
with Python 3.11 or newer on the review machine. Inspect unmatched entries
and verify the dependency versions, V8 and TypeScript notices, tagged source
trees, and Python source list against yt-dlp's requirements and uv.lock.
Update [the input hashes](../third_party/youtube/inputs.json) after review.
Python is only a maintainer tool for this step.

## Updater Signing

The GitHub Releases updater reads:

```text
https://github.com/aindaco1/ascii-vj-remix/releases/latest/download/latest.json
```

Updater packages are signed with a minisign key pair. The public key is
committed in `src-tauri/tauri.conf.json`. The private key must be stored as the
GitHub Actions secret `TAURI_SIGNING_PRIVATE_KEY`; never commit it.
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` is required for the current encrypted
release key.

The current public key was generated with a password-protected key:

```bash
npm run tauri -- signer generate --ci -w /private/tmp/ascii-vj-remix-updater.key -p "$(cat /private/tmp/ascii-vj-remix-updater.password)"
```

For this local workspace, the generated private key is expected at
`/private/tmp/ascii-vj-remix-updater.key` and the password is expected at
`/private/tmp/ascii-vj-remix-updater.password`. Never commit either file.

Set/check the updater key with GitHub CLI:

```bash
npm run updater:secret:check
npm run updater:secret:set
npm run release:secrets:check
npm run release:secrets:check:public
```

The updater secret script passes values to `gh secret set` over stdin, not as
command-line arguments. Use `-- --repo owner/repo` or `-- --key /path/to/key`
after the npm script if the defaults are wrong.

`release:secrets:check:public` requires updater signing and macOS Developer ID
notarization readiness. The current Windows release path publishes unsigned
preview artifacts and does not require Windows signing secrets.

## Local Packaging and App Identity

The FFmpeg source builder retries the official release URL, then falls back to
the MacPorts distfile mirror if the transfer fails. Both paths require the same
pinned SHA-256 before extraction. Setting `ASCILINE_FFMPEG_URL` uses only that
explicit source and disables the fallback.

For updater-disabled local bundles, use the
[contributor commands](CONTRIBUTORS.md#common-commands). On macOS, follow
[Permissions During Development](CONTRIBUTORS.md#macos-permissions-during-development)
for stable development signing.

Production-shaped release packaging still requires the updater key and must not
be installed as a local permission-testing build.

The base config retains `bundle.macOS.signingIdentity = "-"` for portable
packaging defaults, but normal local commands layer
`src-tauri/tauri.dev.conf.json` to change the app name and identifier and disable
production updates. Public macOS release builds use
`src-tauri/tauri.notarized.conf.json` and fail if Developer ID signing and
notarization credentials are missing.

## macOS Release Signing

The established public signing identity is **Developer ID Application: Volver
Health LLC (PWT3Q52LZ2)**. On November 4, 2026, the installed public 1.3.2 app's
signature and Gatekeeper assessment confirmed this identity and notarized trust.
The owner confirmed retaining it for the licensing work. The development app's
Apple Development certificate also belongs to team `PWT3Q52LZ2`. Keep the release
identity separate from the legal publisher wording, Fumblers LLC dba Dust Wave;
this signing continuity does not change that publisher decision.

The supported OS floor is `bundle.macOS.minimumSystemVersion` in
`src-tauri/tauri.conf.json` (13.0). Tauri/Cargo wrappers and the FFmpeg source
builder use it as `MACOSX_DEPLOYMENT_TARGET`; the sidecar builder also sets
compiler/linker minimum-version flags. Building with an Xcode 27 SDK must not
silently raise the runtime minimum to the build host's OS.

`check:ffmpeg-resources` inspects macOS Mach-O minimum-version load commands;
`check:bundle` checks new bundles' `LSMinimumSystemVersion`, app executable,
and staged macOS sidecars against the same floor. Rebuild old sidecars when
these checks fail. Minimum-version metadata is a packaging check; macOS 13
runtime testing is still required to establish older-OS API compatibility.

The Cargo release build override leaves compile-time dependencies unstripped.
This avoids the macOS 27 dyld `mis-aligned LINKEDIT string pool` failure when
loading Rust proc-macros (`E0463` can obscure the loader error). The override
does not change the shipped executable's optimization or stripping settings.

Developer ID signing and notarization require Apple Developer Program
membership, a base64 Developer ID Application `.p12`, its password, a CI
keychain password, and either App Store Connect API credentials or Apple ID
notarization credentials. Check readiness or upload App Store Connect API
credentials with:

```bash
npm run release:secrets:check:notarized
npm run release:secrets:set:macos -- \
  --certificate /path/to/developer-id-application.p12 \
  --certificate-password-file /path/to/p12-password.txt \
  --api-key ABCDE12345 \
  --api-issuer 00000000-0000-0000-0000-000000000000 \
  --api-key-file /path/to/AuthKey_ABCDE12345.p8
```

Apple ID credentials are also supported:

```bash
npm run release:secrets:set:macos -- \
  --certificate /path/to/developer-id-application.p12 \
  --certificate-password-file /path/to/p12-password.txt \
  --apple-id-file /path/to/apple-id-email.txt \
  --apple-password-file /path/to/app-specific-password.txt \
  --apple-team-id TEAMID12345
```

When `--keychain-password-file` is omitted, the script generates a random
temporary keychain password and stores it in `KEYCHAIN_PASSWORD`.

## Windows Signing Tooling

The repository contains an inactive Azure Artifact Signing path in
`src-tauri/tauri.windows-signed.conf.json`, which invokes
`src-tauri/windows-artifact-sign.cmd`; that wrapper calls
`scripts/windows_artifact_sign.ps1`. This signs Windows artifacts before Tauri
creates updater signatures. The current Windows release path does not use this
config and publishes unsigned Windows preview artifacts. Configure the Azure
values only after Windows signing is enabled as a release policy:

```bash
npm run release:secrets:set:windows -- \
  --client-id "<app-client-id>" \
  --tenant-id "<tenant-id>" \
  --client-secret-file /path/to/azure-client-secret.txt \
  --endpoint "https://<region>.codesigning.azure.net/" \
  --account "<signing-account-name>" \
  --certificate-profile "<certificate-profile-name>"
node scripts/check_github_release_secrets.mjs --require-windows-signing
```

The helper stores `AZURE_CLIENT_SECRET` as a GitHub Actions secret and the other
Azure IDs as GitHub repository variables. The Azure client secret is the only
required Windows signing secret; keep it out of shell history and chat logs.
Provider selection and Windows signing rollout remain roadmap decisions; the
inactive tooling does not describe the current distribution posture.

## Native Video Runtime Packaging

Run `npm run video-io:stage` before desktop checks/builds; CI does this for each
binary and packaging job. `check:video-io-resources` verifies the staged NDI
version/hash and notices, including the complete SDK third-party license file. macOS includes NDI and Syphon under Contents/Frameworks
so Tauri signs nested code before signing the app. Windows/Linux package NDI
under resources/video-io for the current architecture. The Linux deb/rpm
packages declare the ALSA runtime for audio and Avahi for network discovery.
Check both package types in fresh containers because the developer packages
already pull in these libraries on build hosts. AppImage users follow the
[host setup](USER_GUIDE.md#linux-ndi-sources-do-not-appear). Bundle notices and pinned
provenance with installers and updater archives. Do not distribute SDK headers,
NDI Tools or SDK example programs as application dependencies.

The pinned NDI 6.4.0 agreement and required end-user notices were reviewed during
implementation; retain its separate component terms and NDI attribution/link.
The Tauri bundle copyright metadata supplies the required trademark statement to the default
native About dialog; the Video I/O link carries the same attribution.
The 6.4.0 Apple installer agreement matches the reviewed 6.3.2 agreement byte for byte. See the [vendor licensing page](https://docs.ndi.video/all/developing-with-ndi/sdk/licensing). Recheck the full agreement and archive
hashes before public redistribution; stop on an upstream checksum change. Preserve
Syphon's BSD license. Verify signed dynamic library loading, installer contents,
clean network-permission/firewall behavior and real input/output after updates.
Published acceptance evidence and unverified platform/device claims are recorded
in the [1.3.0 release record](releases/RELEASE_1.3.0.md).

## Build and Package

Choose the checks in [Testing: Release and Updater](TESTING.md#release-and-updater).
Local build-directory overrides are documented in
[Contributor Guide: First-Time Setup](CONTRIBUTORS.md#first-time-setup).

Local release builds run `npm run ffmpeg:build-sidecar` before
`npm run check:release`. Public release CI keeps the same pinned official FFmpeg
8.1.2 source, completed-download promotion, source SHA-256, disabled network
protocols, and LGPL-compatible resource checks, but builds that runtime in
parallel with `tauri build --no-bundle`. It requires the exact commit's
successful main-push `Desktop` workflow, then hands both outputs to the bundle
jobs as immutable one-day workflow artifacts. The restored app binary is
verified against its commit, platform, version, byte size, and SHA-256 before
`tauri bundle` packages it without recompiling. Runtime builds remain offline;
the isolated FFmpeg job runs only FFmpeg checks, and the package job stages and
validates the complete FFmpeg/NDI/Syphon runtime set before bundling.
Unix artifact downloads restore executable mode on `ffmpeg` and `ffprobe`
before the release-input checks, because zipped artifact transfers reset file
permissions. Runtime hashes and camera-input availability are still verified.
CI may download official source during release builds, but the packaged app
never downloads FFmpeg, codecs, or renderer assets at runtime.

## Published-Artifact Acceptance

The release workflow also runs `scripts/smoke_tauri_release_install.mjs` on
macOS, Windows, and Linux after publishing. It downloads artifacts from GitHub
Releases instead of reusing local build directories, catching missing assets,
bad `latest.json` URLs, installer layout issues, a hidden Update control, and
broken signed updater downloads. macOS additionally extracts consecutive
updater archives, requires the DMG to contain the real app, exact
`/Applications` link, and reviewed Tauri Finder metadata; validates the
downloaded DMG and mounted app; requires the stable production designated
requirement; performs a true updater self-replacement; and validates the
resulting app identity. Release upload does not replace already-published
artifact bytes for the same tag.

If a post-publication runner exposes an acceptance-tooling defect, correct the
tooling and run the `Release Acceptance` workflow against the existing immutable
tag. It reuses the published bytes without rebuilding or replacing assets.

The updater-hop smoke defaults to `ASCILINE_UPDATER_SMOKE_MIN_VERSION=0.9.0`.
Older `0.1.x` releases used an incompatible updater signing key, so they can be
kept as historical releases but cannot be used as a cryptographic updater-hop
baseline for the current app line.

### CI Smoke Hooks

These hooks are inactive unless explicitly enabled through environment variables.

- `ASCILINE_DESKTOP_SMOKE=launch`: bounded launch smoke with a report.
- `ASCILINE_DESKTOP_SMOKE=updater-ui`: requires the packaged production Update
  and Reports controls to remain visible after initialization and requires the
  duplicate top-bar backend readout to be absent.
- `ASCILINE_CRASH_REPORT_SMOKE=submit`: production-only acceptance canary. It
  refuses to run with an existing pending report or an `off` preference,
  captures one hard-coded sanitized report, submits it through the Rust relay
  path, and requires the queue to return to empty.
- `ASCILINE_UPDATER_SMOKE=download`: checks `latest.json`, downloads the signed
  updater package, verifies its signature, writes a report, and exits.
- `ASCILINE_UPDATER_SMOKE=install`: downloads and verifies the updater package,
  writes a pre-install report, and invokes Tauri's installer path.
- `ASCILINE_UPDATER_SMOKE_FORCE_FROM_VERSION`: records the forced older-version
  hop used by CI.

The true app-driven updater hop needs a previous release that already contains
`ASCILINE_UPDATER_SMOKE=install`. Releases before v0.1.5 can only participate in
direct install and updater download smoke.
