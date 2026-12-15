// Optional Apple silicon Dev package. Never stage executables in production resources.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { tauriTargetDir } from './lib/tauri_target_dir.mjs';

if (process.platform !== 'darwin' || process.arch !== 'arm64') throw Error('Requires Apple silicon');
const root = tauriTargetDir(process.cwd());
const cache = join(root, 'youtube-helpers');
const output = join(root, 'youtube-dev');
mkdirSync(cache, { recursive: true });
const yt = '2026.12.12', deno = '2.9.9';
const ytdlp = 'yt-dlp/yt-dlp/', denoland = 'denoland/deno/';
const raw = 'https://raw.githubusercontent.com/';
const files = [
  ['yt.zip', `https://github.com/${ytdlp}releases/download/${yt}/yt-dlp_macos.zip`, '29148ce37b511c90c7df1972b0c42746b20eef22dfc307224a1364ca3b5e1991'],
  ['deno.zip', `https://github.com/${denoland}releases/download/v${deno}/deno-aarch64-apple-darwin.zip`, '09a92f9c78ae8f6215631156dd5585f038aa81f9e20d185d6f8a7dcfe925e17f'],
  ['yt-dlp-LICENSE', raw + ytdlp + yt + '/LICENSE', '7e12e5df4bae12cb21581ba157ced20e1986a0508dd10d0e8a4ab9a4cf94e85c'],
  ['THIRD_PARTY_LICENSES.txt', raw + ytdlp + yt + '/THIRD_PARTY_LICENSES.txt', '510233b06ab5222b087d3384ac82ee3f369fde9991fb71e08175d88b72383584'],
  ['deno-LICENSE.md', raw + denoland + 'v' + deno + '/LICENSE.md', 'f62497fffecc0852960c8d3e6934b9db86d16396e9b604072e923892cae3a588']
];
const run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', timeout: 120000 });
const stage = mkdtempSync(join(cache, 'stage-'));
for (const [name, url, hash] of files) {
  const path = join(cache, hash);
  let data;
  try { data = readFileSync(path); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw Error(`Cannot retrieve ${name} (${response.status})`);
    data = Buffer.from(await response.arrayBuffer());
  }
  if (createHash('sha256').update(data).digest('hex') !== hash) throw Error('Checksum mismatch for ' + name);
  writeFileSync(path, data);
  if (name.endsWith('.zip')) run('/usr/bin/ditto', ['-xk', path, stage]);
  else writeFileSync(join(stage, name), data);
}
// 2026.12.12 already carries certifi 2026.11.20. Verify it with the archive.
const ca = readFileSync(join(stage, '_internal/certifi/cacert.pem'));
if (createHash('sha256').update(ca).digest('hex') !== 'bb92c6ac31c92f4f553bffd6bf093db02c858c23e111b0b4df9bafa3fdbe00d1') throw Error('Unexpected CA bundle');
renameSync(join(stage,'yt-dlp_macos'),join(stage,'yt-dlp'));
// The ZIP expands framework aliases to duplicate files. Restore the standard
// layout before codesign resolves the framework's main executable.
const framework = join(stage, '_internal/Python.framework');
const version = readdirSync(join(framework, 'Versions')).find(name => /^3\.\d+$/.test(name));
if (!version) throw Error('Missing Python framework');
for (const [name, target] of [['Versions/Current', version], ['Python', 'Versions/Current/Python'], ['Resources', 'Versions/Current/Resources']]) {
  rmSync(join(framework, name), { recursive:true });
  symlinkSync(target, join(framework, name));
}
const identity = process.env.ASCILINE_CODESIGN_IDENTITY || run('/usr/bin/security',['find-identity','-v','-p','codesigning']).match(/"(Apple Development:[^"]+)"/)?.[1];
if (!identity) throw Error('Apple Development identity required');
const sign = (file, flags = []) => run('/usr/bin/codesign', ['--force', '--options', 'runtime', '--sign', identity, ...flags, file]);
// PyInstaller includes a Python framework, standalone libraries and extension modules.
// Sign code from the inside out. Only Deno needs JIT.
for (const file of readdirSync(stage, { recursive: true, withFileTypes: true })) {
  if (!file.isFile() || file.parentPath.startsWith(framework)) continue;
  const path = join(file.parentPath, file.name);
  if (!run('/usr/bin/file', ['-b', path]).startsWith('Mach-O')) continue;
  sign(path, file.name === 'deno' ? ['--entitlements', resolve('scripts/deno-dev.plist')] : []);
}
sign(framework);
writeFileSync(join(stage,'versions.json'), JSON.stringify({ yt, deno, inputs:files }));
const source = join(root, 'release/bundle/macos/ASCII VJ Remix Dev.app');
execFileSync('/bin/bash', ['scripts/run_local_desktop_app.sh', '--package-only'], {
  stdio: 'inherit',
  env: { ...process.env, ASCILINE_SOURCE_APP: source, ASCILINE_INSTALL_DIR: output, ASCILINE_CODESIGN_IDENTITY: identity }
});
const app = join(output, 'ASCII VJ Remix Dev.app');
const dest = join(app, 'Contents/Resources/youtube');
renameSync(stage,dest);
sign(app, ['--entitlements', resolve('src-tauri/Entitlements.plist')]);
run('/usr/bin/codesign', ['--verify','--strict','--deep',app]);
for (const [bin,expected] of [['yt-dlp',yt],['deno',deno]]) {
  const args = bin === 'yt-dlp' ? ['--ignore-config','--no-plugin-dirs','--version'] : ['--version'];
  const actual = run(join(dest,bin),args).split('\n')[0];
  if (!actual.includes(expected)) throw Error('Unexpected version for ' + bin);
  console.log(bin, actual);
}
console.log(app);
