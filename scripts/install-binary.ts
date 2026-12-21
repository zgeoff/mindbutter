import { existsSync } from 'node:fs';
import { copyFile, mkdir, rename, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ONNX_RUNTIME_LIBRARY } from '../adapters/encoder-onnx/src/index.ts';

// Copies a built binary and its lib/ folder to `mindbutter/app` under $XDG_DATA_HOME (default
// ~/.local/share), and points `mindbutter` in Bun's bin folder ($BUN_INSTALL/bin, default
// ~/.bun/bin) at it: `bun scripts/install-binary.ts [--from <folder>]`.
const repoDir = join(import.meta.dir, '..');

const args = parseArgs({
  options: { from: { type: 'string', default: join(repoDir, 'apps/cli/dist') } },
});

const home = process.env['HOME'];

if (home === undefined) {
  process.stderr.write('Set HOME to install mindbutter.\n');
  process.exit(2);
}

const appDir = join(
  process.env['XDG_DATA_HOME'] ?? join(home, '.local', 'share'),
  'mindbutter',
  'app',
);

const binDir = join(process.env['BUN_INSTALL'] ?? join(home, '.bun'), 'bin');
const files = ['mindbutter', join('lib', ONNX_RUNTIME_LIBRARY)];
const missing = files.filter((name) => !existsSync(join(args.values.from, name)));

if (missing.length > 0) {
  process.stderr.write(
    `${args.values.from} has no ${missing.join(' or ')}. Run \`bun run build\` first.\n`,
  );

  process.exit(1);
}

await mkdir(join(appDir, 'lib'), { recursive: true });
await mkdir(binDir, { recursive: true });

// Each file and the link go in under a temporary name and are renamed into place, because a
// running `mindbutter serve` holds the old binary open and a copy over it fails with ETXTBSY.
for (const name of files) {
  const temporaryPath = join(appDir, `${name}.${String(process.pid)}.tmp`);

  await copyFile(join(args.values.from, name), temporaryPath);
  await rename(temporaryPath, join(appDir, name));
}

const linkPath = join(binDir, 'mindbutter');
const temporaryLink = `${linkPath}.${String(process.pid)}.tmp`;

await symlink(join(appDir, 'mindbutter'), temporaryLink);
await rename(temporaryLink, linkPath);

process.stdout.write(
  `Installed ${join(appDir, 'mindbutter')} and linked ${linkPath} to it. Restart mindbutter serve to run it.\n`,
);
