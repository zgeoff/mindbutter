import { expect, test } from 'bun:test';
import { readdirSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createTempDir, writeTreeFiles } from '@zgeoff/testing/fs';
import { $ } from 'bun';

function setupTest() {
  const folder = createTempDir('mindbutter-test-install');
  const home = join(folder.path, 'home');

  const install = (from: string, env: Record<string, string> = {}) =>
    $`bun ${join(import.meta.dir, 'install-binary.ts')} --from ${from}`
      .env({ PATH: process.env['PATH'] ?? '', HOME: home, ...env })
      .nothrow()
      .quiet();

  return { folder, home, install };
}

test('it copies the binary and its library out of the build folder and links bun bin to the copy', async () => {
  const ctx = setupTest();
  const built = join(ctx.folder.path, 'dist');

  await writeTreeFiles(built, { mindbutter: 'binary v1', 'lib/libonnxruntime.so.1': 'library v1' });

  await writeTreeFiles(ctx.home, {
    '.bun/bin/mindbutter': {
      symlink: '../install/global/node_modules/@mindbutter/cli/src/main.ts',
    },
  });

  const result = await ctx.install(built);

  const target = readlinkSync(join(ctx.home, '.bun/bin/mindbutter'));
  const appDir = join(ctx.home, '.local/share/mindbutter/app');
  const releases = readdirSync(appDir);

  expect([
    result.exitCode,
    releases,
    target,
    await Bun.file(target).text(),
    await Bun.file(join(target, '../lib/libonnxruntime.so.1')).text(),
  ]).toStrictEqual([
    0,
    [expect.stringMatching(/^\d+$/u)],
    join(appDir, releases[0] ?? '', 'mindbutter'),
    'binary v1',
    'library v1',
  ]);
});

test('it links to the new copy and removes the old one when it installs over an earlier install', async () => {
  const ctx = setupTest();
  const first = join(ctx.folder.path, 'first');
  const second = join(ctx.folder.path, 'second');

  await writeTreeFiles(first, { mindbutter: 'binary v1', 'lib/libonnxruntime.so.1': 'library v1' });

  await writeTreeFiles(second, {
    mindbutter: 'binary v2',
    'lib/libonnxruntime.so.1': 'library v2',
  });

  await ctx.install(first);

  const result = await ctx.install(second);

  const target = readlinkSync(join(ctx.home, '.bun/bin/mindbutter'));

  expect([
    result.exitCode,
    await Bun.file(target).text(),
    await Bun.file(join(target, '../lib/libonnxruntime.so.1')).text(),
    readdirSync(join(ctx.home, '.local/share/mindbutter/app')),
  ]).toStrictEqual([0, 'binary v2', 'library v2', [expect.stringMatching(/^\d+$/u)]]);
});

test('it installs under $XDG_DATA_HOME and links in $BUN_INSTALL/bin when both are set', async () => {
  const ctx = setupTest();
  const built = join(ctx.folder.path, 'dist');

  await writeTreeFiles(built, { mindbutter: 'binary v1', 'lib/libonnxruntime.so.1': 'library v1' });

  const dataHome = join(ctx.folder.path, 'data');
  const bunHome = join(ctx.folder.path, 'bun');

  const result = await ctx.install(built, { XDG_DATA_HOME: dataHome, BUN_INSTALL: bunHome });

  const appDir = join(dataHome, 'mindbutter/app');
  const releases = readdirSync(appDir);

  expect([result.exitCode, readlinkSync(join(bunHome, 'bin/mindbutter'))]).toStrictEqual([
    0,
    join(appDir, releases[0] ?? '', 'mindbutter'),
  ]);
});

test('it installs under ~/.local/share when $XDG_DATA_HOME is relative', async () => {
  const ctx = setupTest();
  const built = join(ctx.folder.path, 'dist');

  await writeTreeFiles(built, { mindbutter: 'binary v1', 'lib/libonnxruntime.so.1': 'library v1' });

  const result = await ctx.install(built, { XDG_DATA_HOME: 'data' });

  const appDir = join(ctx.home, '.local/share/mindbutter/app');
  const releases = readdirSync(appDir);

  expect([result.exitCode, readlinkSync(join(ctx.home, '.bun/bin/mindbutter'))]).toStrictEqual([
    0,
    join(appDir, releases[0] ?? '', 'mindbutter'),
  ]);
});

test('it refuses with exit code 1 and names the build command when the build folder has no binary', async () => {
  const ctx = setupTest();
  const built = join(ctx.folder.path, 'dist');

  await writeTreeFiles(built, { 'lib/libonnxruntime.so.1': 'library v1' });

  const result = await ctx.install(built);

  expect([result.exitCode, result.stderr.toString()]).toStrictEqual([
    1,
    `${built} has no mindbutter. Run \`bun run build\` first.\n`,
  ]);
});
