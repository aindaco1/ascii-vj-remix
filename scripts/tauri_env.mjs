import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { applyTauriTargetDir } from './lib/tauri_target_dir.mjs';
import { applyMacosDeploymentTarget } from './lib/macos_deployment_target.mjs';
import { youtubeBundle } from './lib/youtube_helpers.mjs';

function commandWorks(command, args = ['--version'], env = process.env) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env,
    shell: process.platform === 'win32'
  });
  return result.status === 0;
}

function rustupToolchainBin() {
  const result = spawnSync('rustup', ['which', 'cargo'], {
    encoding: 'utf8',
    shell: process.platform === 'win32'
  });
  if (result.status !== 0) return null;

  const cargoPath = result.stdout.trim();
  return cargoPath ? path.dirname(cargoPath) : null;
}

const env = { ...process.env };
applyTauriTargetDir(process.cwd(), env);
applyMacosDeploymentTarget(env);

if (!commandWorks('cargo', ['--version'], env)) {
  const toolchainBin = rustupToolchainBin();
  if (toolchainBin) {
    env.PATH = `${toolchainBin}${path.delimiter}${env.PATH || ''}`;
  }
}

const args = process.argv.slice(2);
const release = env.ASCILINE_YOUTUBE_RELEASE === '1';
const dev = env.ASCILINE_YOUTUBE_DEV === '1';
if (dev && release) throw Error('Conflicting YouTube build identities');
if ((release || (dev && process.platform !== 'darwin')) && !args.includes('--no-bundle')) {
  const index = args.indexOf('--config') + 1;
  const overlay = index ? JSON.parse(readFileSync(args[index])) : {};
  const base = JSON.parse(readFileSync('src-tauri/tauri.conf.json'));
  const config = youtubeBundle(base, overlay, process.platform, release);
  if (release && env.REMIX_INSTALL_TEST === '1') {
    // Disposable installer checks never get release keys or a live update feed.
    config.bundle.createUpdaterArtifacts = false;
    config.plugins = { updater: { endpoints: [] } };
  }
  const file = 'src-tauri/tauri.youtube.conf.json';
  writeFileSync(file, JSON.stringify(config));
  if (index) args[index] = file;
  else args.push('--config', file);
}
const child = spawn('tauri', args, {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32'
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
