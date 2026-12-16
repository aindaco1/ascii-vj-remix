import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { basename, join } from 'node:path';
import { tauriTargetDir } from './tauri_target_dir.mjs';
import { sha256 } from './distribution_licenses.mjs';

const folder = 'third_party/youtube';
export const inputs = JSON.parse(await readFile(join(folder, 'inputs.json')));
export const helperCache = join(tauriTargetDir(process.cwd()), 'youtube-helpers');

export function youtubeBundle(base, overlay, platform, release) {
  const expected = release ? 'com.asciline.remix' : 'com.asciline.remix.dev';
  if ((overlay.identifier ?? base.identifier) !== expected) throw Error('Unexpected YouTube build identity');
  const bundle = { ...overlay.bundle };
  if (platform === 'win32') {
    bundle.resources = [...base.bundle.resources, 'resources/youtube/**/*'];
    bundle.windows = { ...bundle.windows, webviewInstallMode: { type: 'offlineInstaller' } };
  } else if (platform === 'linux') {
    // linuxdeploy rewrites ELF binaries in usr/lib, breaking PyInstaller.
    const files = { [`/usr/libexec/ascii-vj-remix${release ? '' : '-dev'}/youtube`]: 'resources/youtube' };
    bundle.linux = { appimage: { files }, deb: { files }, rpm: { files } };
  } else if (platform === 'darwin') {
    // macOS.files preserves the signed Python framework's relative symlinks.
    bundle.macOS = { ...bundle.macOS, files: { 'Resources/resources/youtube': 'resources/youtube' } };
  } else throw Error('Unsupported YouTube platform');
  return { ...overlay, bundle };
}

export async function pinnedFile([url, hash]) {
  const path = join(helperCache, hash);
  let bytes;
  try {
    bytes = await readFile(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
    if (!response.ok) throw Error('Cannot retrieve ' + url + ' (' + response.status + ')');
    bytes = Buffer.from(await response.arrayBuffer());
    if (sha256(bytes) !== hash) throw Error('Download checksum mismatch for ' + url);
    await mkdir(helperCache, { recursive: true });
    await writeFile(path, bytes);
    return path;
  }
  if (sha256(bytes) !== hash) throw Error('Cache checksum mismatch for ' + url);
  return path;
}

export const noticeNames = ['NOTICE.md', ...Object.keys(inputs.notices)];
export const helperFiles = process.platform === 'win32'
  ? ['versions.json', 'bin/python.exe', 'lib/python314.zip', 'yt-dlp.pyz', 'deno.exe']
  : ['versions.json', 'yt-dlp', 'deno'];

export async function helperNotices(out) {
  for (const name of noticeNames) {
    const bytes = await readFile(join(folder, name));
    if (inputs.notices[name] && sha256(bytes) !== inputs.notices[name]) {
      throw Error('Changed YouTube notice or source list: ' + name);
    }
    const file = join(out, 'YouTube-' + name.replace(/\.gz$/, ''));
    await writeFile(file, name.endsWith('.gz') ? gunzipSync(bytes) : bytes);
  }
}

// Include the release tree with the PyInstaller recipes and uv.lock. The
// published yt-dlp.tar.gz alone omits those files. Keep this review set
// separate from the host OS libraries collected from the Linux AppImage.
export async function sourceInputs(platform = process.platform) {
  const lock = await readFile(join(folder, 'python-sources.json'));
  if (sha256(lock) !== inputs.pythonSourceSha256) throw Error('Changed helper source inventory');
  const python = JSON.parse(lock);
  // Windows uses the Python zipapp, certifi and the MSYS2 UCRT64 interpreter.
  // The other platforms use the upstream PyInstaller builds.
  if (platform === 'win32') return [
    ...Object.entries(inputs.sources),
    ...Object.entries(inputs.native.win32),
    ...python.filter(([url]) => basename(url).startsWith('certifi-')).map(p => [basename(p[0]), p])
  ];
  const runtime = platform === 'darwin' ? inputs.apple : inputs.x64;
  return [
    ...Object.entries(inputs.sources),
    ...Object.entries(inputs.curl),
    ...Object.entries(runtime),
    ...Object.entries(inputs.native[platform]),
    ...python.map(p => [basename(p[0]), p])
  ];
}

export async function helperSources(out) {
  await mkdir(out, { recursive: true });
  for (const [name, pin] of await sourceInputs()) {
    await copyFile(await pinnedFile(pin), join(out, name));
  }
}

export async function verifyHelperSources(manifest) {
  const inventory = new Map(manifest.files.map(f => [f.path, f.sha256]));
  for (const [name, [,digest]] of await sourceInputs()) {
    if (inventory.get('youtube/' + name) !== digest) throw Error('Missing or changed helper source: ' + name);
  }
}
