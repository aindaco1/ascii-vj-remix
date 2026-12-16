import { readFile, readdir, mkdir, mkdtemp, rm, cp, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { verifyHelperSources } from "./lib/youtube_helpers.mjs";
import { tauriTargetDir } from "./lib/tauri_target_dir.mjs";
import { withMountedMacosDmg } from "./lib/macos_dmg.mjs";
import { extractVerifiedAppImage, isElf, separatelyCoveredElf } from "./lib/appimage_provenance.mjs";
import {
  verifyManifest,
  verifySourceBundle,
  filesBelow,
  sha256,
} from "./lib/distribution_licenses.mjs";
const root = fileURLToPath(new URL("..", import.meta.url));
const profile = "release",
  sourceOut = path.join(root, ".compliance/artifacts");
const licenses = path.join(root, "src-tauri/resources/licenses");
const manifest = JSON.parse(
  await readFile(path.join(licenses, "manifest.json")),
);
await verifyManifest(licenses, manifest);
const catalog = JSON.parse(
  await readFile(path.join(licenses, "dependency-catalog.json")),
);
if (
  catalog.cargoLockSha256 !==
    sha256(await readFile(path.join(root, "src-tauri/Cargo.lock"))) ||
  catalog.npmLockSha256 !==
    sha256(await readFile(path.join(root, "package-lock.json")))
)
  throw new Error("Dependency notices are stale");
const artifactNames = [
  `ascii-vj-remix-${manifest.version}-${manifest.platform}-sources.tar.gz`,
];
if (process.platform === "linux")
  artifactNames.push(
    `ascii-vj-remix-${manifest.version}-${manifest.platform}-native-sources.tar.gz`,
  );
const temp = await mkdtemp(path.join(os.tmpdir(), "ascii-distribution-"));
try {
  for (const [index, artifactName] of artifactNames.entries()) {
    const info = JSON.parse(
      await readFile(path.join(sourceOut, `${artifactName}.json`)),
    );
    if (
      info.file !== artifactName ||
      info.version !== manifest.version ||
      info.platform !== manifest.platform ||
      info.sha256 !== sha256(await readFile(path.join(sourceOut, artifactName)))
    )
      throw new Error("Source archive identity/digest mismatch");
    const src = path.join(temp, `source-${index}`);
    await mkdir(src);
    execFileSync("tar", [
      "-xzf",
      path.join(sourceOut, artifactName),
      "-C",
      src,
    ]);
    const snapshot = JSON.parse(await readFile(path.join(src, "source-manifest.json")));
    await verifySourceBundle(src, snapshot, manifest);
    if (index === 0) await verifyHelperSources(snapshot);
  }
  console.log(
    "Source archive hashes and release identity verified. See YouTube-NOTICE.md for outstanding review.",
  );
  if (!process.argv.includes("--sources-only")) {
    const bundle = path.join(tauriTargetDir(root), profile, "bundle");
    // Unlike source traversal, app bundles may contain legitimate framework symlinks.
    async function regularFiles(dir) {
      const out = [];
      for (const e of await readdir(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...(await regularFiles(p)));
        else if (e.isFile()) out.push(p);
      }
      return out;
    }
    // Compare the contents, including signed Mac binaries. MSI cabinets may
    // replace filenames with IDs. Restrict large reads to expected file sizes.
    const helpers = new Map();
    const sizes = new Set();
    if (process.env.ASCILINE_YOUTUBE_RELEASE === "1") {
      const dir = path.join(root, "src-tauri/resources/youtube");
      const staged = await regularFiles(dir);
      const suffix = process.platform === "win32" ? ".exe" : "";
      for (const name of ["versions.json", "yt-dlp" + suffix, "deno" + suffix]) {
        if (!staged.includes(path.join(dir, name))) throw Error("Missing helper " + name);
      }
      for (const file of staged) {
        const bytes = await readFile(file);
        helpers.set(sha256(bytes), path.relative(dir, file));
        sizes.add(bytes.length);
      }
    }
    const archives = (await regularFiles(bundle)).filter((n) =>
      /\.(dmg|app\.tar\.gz|exe|msi|deb|rpm|AppImage)$/.test(n),
    );
    const expected = {
      darwin: [".dmg", ".app.tar.gz"],
      win32: [".exe", ".msi"],
      linux: [".deb", ".rpm", ".AppImage"],
    }[process.platform];
    for (const suffix of expected)
      if (!archives.some((n) => n.endsWith(suffix)))
        throw new Error(`Missing installer ${suffix}`);
    const sevenzip =
      process.env.ASCII_SEVENZIP ||
      (process.platform === "win32"
        ? "C:\\Program Files\\7-Zip\\7z.exe"
        : "7zz");
    for (const [i, archive] of archives.entries()) {
      const dest = path.join(temp, `archive-${i}`);
      await mkdir(dest);
      if (archive.endsWith(".dmg"))
        await withMountedMacosDmg(archive, ({ appPath }) =>
          cp(path.join(appPath, "Contents/Resources/resources"), dest, { recursive: true, verbatimSymlinks: true }));
      else if (archive.endsWith(".app.tar.gz"))
        execFileSync("tar", ["-xzf", archive, "-C", dest]);
      else if (archive.endsWith(".AppImage"))
        await extractVerifiedAppImage(root, archive, dest);
      else
        execFileSync(sevenzip, ["x", "-y", `-o${dest}`, archive], {
          stdio: "pipe",
        });
      // AppImage and updater tar extraction already yield the complete payload.
      // Do not unpack bundled corresponding-source archives into that inventory.
      // Other installer containers can expose nested filesystem archives.
      const nestedPasses = /\.(AppImage|app\.tar\.gz|dmg)$/.test(archive) ? 0 : 3;
      for (let pass = 0; pass < nestedPasses; pass++) {
        const nested = (await regularFiles(dest)).filter((p) =>
          /\.(cpio|tar|tar\.xz|tar\.gz|tar\.zst|cab|hfs)$/.test(p),
        );
        if (!nested.length) break;
        for (const [j, p] of nested.entries()) {
          const to = `${p}.unpacked`;
          await mkdir(to, { recursive: true });
          execFileSync(sevenzip, ["x", "-y", `-o${to}`, p], { stdio: "pipe" });
          await rm(p);
        }
      }
      const files = await regularFiles(dest),
        hashes = new Set();
      for (const p of files) {
        const { size } = await stat(p);
        if (size <= 20 * 1024 * 1024 || sizes.has(size))
          hashes.add(sha256(await readFile(p)));
      }
      for (const [digest, name] of helpers)
        if (!hashes.has(digest))
          throw Error(`${path.basename(archive)} missing or changed YouTube program file: ${name}`);
      // Content validation also handles MSI's opaque cabinet names.
      for (const f of manifest.files)
        if (!hashes.has(f.sha256))
          throw new Error(
            `${path.basename(archive)} missing/changed legal resource: ${f.path}`,
          );
      if (archive.endsWith(".AppImage")) {
        const native = JSON.parse(
          await readFile(path.join(licenses, "native-system-catalog.json")),
        );
        for (const p of files) {
          const data = await readFile(p);
          if (!isElf(data) && data.subarray(0, 2).toString() !== "#!") continue;
          if (isElf(data) && separatelyCoveredElf(path.relative(dest, p), data)) continue;
          const hash = sha256(data);
          if (!native.files.some((f) => f.sha256 === hash))
            throw new Error(`Unrecorded AppImage library: ${path.basename(p)}`);
        }
      }
      console.log(`License payload verified: ${path.basename(archive)}`);
    }
    const target = path.join(tauriTargetDir(root), profile, "release-assets");
    await mkdir(target, { recursive: true });
    for (const f of artifactNames.flatMap((n) => [n, `${n}.json`]))
      await cp(path.join(sourceOut, f), path.join(target, f));
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
