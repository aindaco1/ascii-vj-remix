// Build the isolated Windows helper using only pinned packages and bsdtar.
// Keep Python's own prefix layout so the standard library and extension
// modules load without a machine-wide install or a user PATH.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { zstdDecompressSync } from 'node:zlib';
import { inputs, pinnedFile, sourceInputs } from './youtube_helpers.mjs';
import { sha256 } from './distribution_licenses.mjs';

export function windowsPackages() {
  const lock = readFileSync('third_party/youtube/windows-python.json');
  if (sha256(lock) !== inputs.windowsPythonSha256) throw Error('Changed Windows Python inventory');
  return JSON.parse(lock);
}

export function verifyWindowsPython(folder) {
  const rows = readFileSync('third_party/youtube/windows-runtime.tsv', 'utf8').trim().split(/\r?\n/).slice(1);
  for (const row of rows) {
    const [file, digest] = row.split('\t');
    if (sha256(readFileSync(join(folder, file))) !== digest) throw Error('Wrong Windows runtime file: ' + file);
  }
}

export async function stageWindowsPython(folder) {
  const dest = resolve(folder);
  const lib = join(dest, 'lib/python3.14');
  const temp = mkdtempSync(join(tmpdir(), 'remix-python-'));
  const archive = join(temp, 'package.tar');
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32/tar.exe') : 'bsdtar';
  const run = (...args) => execFileSync(tar, args, {timeout:120000});
  try {
    mkdirSync(lib, {recursive:true});
    for (const [name, item] of Object.entries(windowsPackages())) {
      const file = await pinnedFile(item.package);
      writeFileSync(archive, zstdDecompressSync(readFileSync(file)));
      run('-xf', archive, '-C', dest, '--strip-components', '1', ...item.files.map(f => 'ucrt64/' + f));
      if (name !== 'python') continue;

      // Store the library uncompressed. Python needs encodings before zlib
      // is loaded. Exclude development, GUI, site and test packages.
      run('-xf', archive, '-C', temp, '--strip-components', '3',
        ...['test', 'idlelib', 'tkinter', 'ensurepip', 'site-packages', 'Tools', 'turtledemo']
          .map(name => '--exclude=*/' + name + '/*'), 'ucrt64/lib/python3.14/*.py');
      copyFileSync(join(temp, 'os.py'), join(lib, 'os.py'));
      run('-cf', join(dest, 'lib/python314.zip'), '--format', 'zip', '--options', 'zip:compression=store',
        '-C', temp, ...readdirSync(temp).filter(n => n !== 'package.tar'));
    }
    const [name, pin] = (await sourceInputs('win32')).find(([name]) => name.startsWith('certifi-'));
    run('-xf', await pinnedFile(pin), '-C', lib, '--strip-components', '1', '--exclude=*/tests/*',
      name.replace('.tar.gz', '') + '/certifi');
    verifyWindowsPython(dest);
  } finally {
    rmSync(temp, {recursive:true, force:true});
  }
}
