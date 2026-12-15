import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { applyTauriTargetDir } from './lib/tauri_target_dir.mjs';
import { applyMacosDeploymentTarget } from './lib/macos_deployment_target.mjs';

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
if (env.ASCILINE_YOUTUBE_DEV === '1' && process.platform !== 'darwin') {
  const index = args.indexOf('src-tauri/tauri.dev.conf.json');
  if (index < 1 || args[index - 1] !== '--config') throw Error('YouTube requires the Dev build identity');
  const dev = JSON.parse(readFileSync(args[index]));
  if (process.platform === 'win32') {
    const base = JSON.parse(readFileSync('src-tauri/tauri.conf.json'));
    dev.bundle.resources = [...base.bundle.resources, 'resources/youtube/**/*'];
    dev.bundle.windows = { webviewInstallMode: { type: 'offlineInstaller' } };
  } else {
    // linuxdeploy rewrites every ELF under usr/lib. Rewriting a PyInstaller
    // executable can damage its appended payload. Preserve upstream bytes.
    const files = { '/usr/libexec/ascii-vj-remix-dev/youtube': 'resources/youtube' };
    dev.bundle.linux = { appimage: { files }, deb: { files }, rpm: { files } };
  }
  args[index] = 'src-tauri/tauri.youtube.conf.json';
  writeFileSync(args[index], JSON.stringify(dev));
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
