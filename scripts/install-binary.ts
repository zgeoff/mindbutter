import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, rename, rm, symlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { $ } from 'bun';
import { ONNX_RUNTIME_LIBRARY } from '../adapters/encoder-onnx/src/index.ts';

// Copies a built binary and its lib/ folder into a new folder under `mindbutter/app` in
// $XDG_DATA_HOME (default ~/.local/share), points `mindbutter` in Bun's global bin folder at it,
// and removes the older copies: `bun scripts/install-binary.ts [--from <folder>]`.
const repoDir = join(import.meta.dir, '..');

const args = parseArgs({
  options: { from: { type: 'string', default: join(repoDir, 'apps/cli/dist') } },
});

const files = ['mindbutter', join('lib', ONNX_RUNTIME_LIBRARY)];
const missing = files.filter((name) => !existsSync(join(args.values.from, name)));

if (missing.length > 0) {
  process.stderr.write(
    `${args.values.from} has no ${missing.join(' or ')}. Run \`bun run build\` first.\n`,
  );

  process.exit(1);
}

// The XDG Base Directory spec ignores an empty or relative XDG_DATA_HOME.
const dataHome = process.env['XDG_DATA_HOME'] ?? '';
const dataDir = isAbsolute(dataHome) ? dataHome : join(homedir(), '.local', 'share');
const appDir = join(dataDir, 'mindbutter', 'app');

const binOutput = await $`bun pm -g bin`.text();

const binDir = binOutput.trim();
const release = join(appDir, String(Date.now()));
const staging = `${release}.tmp`;

// The binary and its library go live together, through one rename of their folder and one of the
// link, so no caller runs a new binary beside an old library. A running `mindbutter serve` keeps
// the files it opened after their folder is removed.
for (const name of files) {
  await mkdir(dirname(join(staging, name)), { recursive: true });
  await copyFile(join(args.values.from, name), join(staging, name));
}

await rename(staging, release);
await mkdir(binDir, { recursive: true });

const linkPath = join(binDir, 'mindbutter');
const temporaryLink = `${linkPath}.${String(process.pid)}.tmp`;

await symlink(join(release, 'mindbutter'), temporaryLink);
await rename(temporaryLink, linkPath);

for (const entry of await readdir(appDir)) {
  if (join(appDir, entry) !== release) {
    await rm(join(appDir, entry), { recursive: true, force: true });
  }
}

process.stdout.write(
  `Installed ${join(release, 'mindbutter')} and linked ${linkPath} to it. Restart mindbutter serve to run it.\n`,
);
