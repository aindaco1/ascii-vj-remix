import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { tauriTargetDir } from './tauri_target_dir.mjs';
import { sha256 } from './distribution_licenses.mjs';

const folder = 'third_party/youtube';
export const inputs = JSON.parse(await readFile(join(folder, 'inputs.json')));
export const helperCache = join(tauriTargetDir(process.cwd()), 'youtube-helpers');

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

export async function helperNotices(out) {
  for (const name of ['NOTICE.md', 'inputs.json', ...Object.keys(inputs.notices)]) {
    const bytes = await readFile(join(folder, name));
    if (inputs.notices[name] && sha256(bytes) !== inputs.notices[name]) {
      throw Error('Changed YouTube notice or source list: ' + name);
    }
    await writeFile(join(out, 'YouTube-' + name), bytes);
  }
}

// Include the release tree with the PyInstaller recipes and uv.lock. The
// published yt-dlp.tar.gz alone omits those files. Keep this review set
// separate from the host OS libraries collected from the Linux AppImage.
export async function helperSources(out) {
  await mkdir(out, { recursive: true });
  const python = JSON.parse(await readFile(join(folder, 'python-sources.json')));
  for (const [name, pin] of [...Object.entries(inputs.sources), ...python.map(p => [basename(p[0]), p])]) {
    await copyFile(await pinnedFile(pin), join(out, name));
  }
}
