// Inspect the installer payload, then exercise the same Rust code that runs in the app.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { strict as assert } from 'node:assert';
import { tauriTargetDir } from './lib/tauri_target_dir.mjs';
import { extractVerifiedAppImage } from './lib/appimage_provenance.mjs';
import { verifyManifest, sha256 } from './lib/distribution_licenses.mjs';
import { noticeNames } from './lib/youtube_helpers.mjs';

const root = process.cwd();
const target = tauriTargetDir(root);
const mac = process.platform === 'darwin';
const win = process.platform === 'win32';
const run = (cmd, args, options) => execFileSync(cmd, args, { stdio: 'inherit', timeout: 300000, ...options });
const manifest = JSON.parse(readFileSync('src-tauri/resources/licenses/manifest.json'));
const install = process.env.REMIX_INSTALL_TEST === '1';
if (install && win && (process.env.GITHUB_ACTIONS !== 'true' || process.env.REMIX_RUNNER !== 'github-hosted')) {
  throw Error('Only install on disposable GitHub-hosted runners');
}

async function check(resources) {
  await verifyManifest(join(resources, 'licenses'), manifest);
  const index = readFileSync(join(resources, 'licenses/index.html'), 'utf8');
  for (const name of noticeNames) {
    assert(index.includes('YouTube-' + name.replace(/\.gz$/, '')), 'Missing license in application: ' + name);
  }
  if (!mac) {
    const product = process.env.ASCILINE_YOUTUBE_RELEASE === '1' ? 'ascii-vj-remix' : 'ascii-vj-remix-dev';
    const dir = win ? join(resources, 'youtube') : join(resources, '../../../libexec', product, 'youtube');
    for (const name of ['yt-dlp', 'deno', 'versions.json']) {
      const file = name + (win && name !== 'versions.json' ? '.exe' : '');
      assert.equal(sha256(readFileSync(join(dir, file))),
        sha256(readFileSync(join('src-tauri/resources/youtube', file))), 'Modified helper: ' + file);
    }
  }
  run(process.execPath, ['scripts/cargo_env.mjs', 'test', '--manifest-path', 'src-tauri/Cargo.toml',
    '--lib', 'youtube::package_test::packaged_youtube_offline', '--', '--ignored', '--exact'], {
    env: { ...process.env, REMIX_TEST_RESOURCES: resources }
  });
}

// Real Windows installation also exercises installer actions, WebView detection
// and permissions. Keep /D and _?= last and use a path without spaces for NSIS.
async function installWindows(format, archive, dir) {
  const nsis = format === 'nsis';
  if (nsis) run(archive, ['/S', '/D=' + dir]);
  else run('msiexec.exe', ['/i', archive, '/qn', '/norestart', 'INSTALLDIR=' + dir]);
  const app = join(dir, 'ascii-vj-remix.exe');
  try {
    assert(existsSync(app), 'Missing installed application in ' + dir);
    await check(join(dir, 'resources'));
    run(process.execPath, ['scripts/smoke_native_output_perf.mjs'], {
      env: { ...process.env, ASCILINE_SOURCE_APP: app, ASCILINE_INSTALLED_SMOKE: '1', ASCILINE_REQUIRE_YOUTUBE: '1' }
    });
  } finally {
    if (nsis) run(join(dir, 'uninstall.exe'), ['/S', '_?=' + dir]);
    else run('msiexec.exe', ['/x', archive, '/qn', '/norestart']);
  }
  assert(!existsSync(app), 'Uninstall left the app in place');
  console.log('Installed, played and uninstalled ' + format);
}

if (mac) {
  await check(join(target, 'youtube-dev/ASCII VJ Remix Dev.app/Contents/Resources/resources'));
} else {
  const formats = win ? ['nsis', 'msi'] : ['appimage', 'deb', 'rpm'];
  for (const format of formats) {
    const folder = join(target, 'release/bundle', format);
    const archives = readdirSync(folder).filter(n => n.toLowerCase().endsWith('.' + (format === 'nsis' ? 'exe' : format)));
    assert.equal(archives.length, 1, 'Expected exactly one ' + format);
    const archive = join(folder, archives[0]);
    console.log('Testing ' + archive);
    const dir = mkdtempSync(join(tmpdir(), 'remix-'));
    try {
      if (win && install) {
        await installWindows(format, archive, dir);
        continue;
      }
      if (format === 'appimage') await extractVerifiedAppImage(root, archive, dir);
      if (format === 'deb') run('dpkg-deb', ['-x', archive, dir]);
      if (format === 'rpm') run('bsdtar', ['-xf', archive, '-C', dir]);
      if (format === 'nsis') run('7z', ['x', '-y', '-o' + dir, archive], {stdio:'pipe'});
      if (format === 'msi') run('msiexec.exe', ['/a', archive, '/qn', 'TARGETDIR=' + dir]);
      const found = readdirSync(dir, { recursive:true, withFileTypes:true })
        .filter(e => e.name === 'YouTube-NOTICE.md' && e.parentPath.endsWith('licenses'));
      assert.equal(found.length, 1, 'Missing or duplicate packaged YouTube resources');
      await check(dirname(found[0].parentPath));
    } finally {
      rmSync(dir, { recursive:true, force:true, maxRetries:3 });
    }
  }
}
