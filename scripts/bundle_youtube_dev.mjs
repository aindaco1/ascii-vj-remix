// Isolated Dev candidates only. Production resources never glob the helper tree.
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { tauriTargetDir } from './lib/tauri_target_dir.mjs';
import { helperCache, inputs, pinnedFile } from './lib/youtube_helpers.mjs';

const os = process.platform;
const mac = os === 'darwin', win = os === 'win32';
if (!inputs.yt[os] || process.arch !== (mac ? 'arm64' : 'x64')) throw Error('Unsupported YouTube candidate target');
const root = tauriTargetDir(process.cwd());
const output = join(root, 'youtube-dev');
const yt = inputs.yt.version, deno = inputs.deno.version;
const run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', timeout: 120000 });
const build = (...args) => execFileSync(process.execPath, [process.env.npm_execpath, 'run', ...args], {
  stdio: 'inherit', env: { ...process.env, ASCILINE_YOUTUBE_DEV: '1' }
});

const [binary, runtime] = await Promise.all([inputs.yt[os], inputs.deno[os]].map(pinnedFile));
const stage = mac ? mkdtempSync(join(helperCache, 'stage-')) : resolve('src-tauri/resources/youtube');
if (!mac) {
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
}
writeFileSync(join(stage, 'versions.json'), JSON.stringify({ yt, deno, inputs: [inputs.yt[os], inputs.deno[os]] }));
if (mac) {
  build('tauri:build:dev', '--', '--bundles', 'app', '--ci');
  for (const archive of [binary, runtime]) run('/usr/bin/ditto', ['-xk', archive, stage]);
  signMac();
} else {
  const dest = join(stage, win ? 'yt-dlp.exe' : 'yt-dlp');
  copyFileSync(binary, dest);
  if (win) {
    run(join(process.env.SystemRoot, 'System32/tar.exe'), ['-xf', runtime, '-C', stage, 'deno.exe']);
  } else {
    run('unzip', ['-q', runtime, 'deno', '-d', stage]);
    for (const path of [dest, join(stage, 'deno')]) chmodSync(path, 0o755);
  }
  build(win ? 'bundle:test' : 'bundle:test:linux');
}

function signMac() {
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
  const source = join(root, 'release/bundle/macos/ASCII VJ Remix Dev.app');
  execFileSync('/bin/bash', ['scripts/run_local_desktop_app.sh', '--package-only'], {
    stdio: 'inherit',
    env: { ...process.env, ASCILINE_SOURCE_APP: source, ASCILINE_INSTALL_DIR: output, ASCILINE_CODESIGN_IDENTITY: identity }
  });
  const app = join(output, 'ASCII VJ Remix Dev.app');
  const dest = join(app, 'Contents/Resources/resources/youtube');
  renameSync(stage,dest);
  sign(app, ['--entitlements', resolve('src-tauri/Entitlements.plist')]);
  run('/usr/bin/codesign', ['--verify','--strict','--deep',app]);
  console.log(app);
}
