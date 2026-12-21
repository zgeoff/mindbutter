import { expect, test } from 'bun:test';
import { readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createTempDir, writeTreeFiles } from '@zgeoff/testing/fs';
import { $ } from 'bun';

function setupTest() {
  const folder = createTempDir('mindbutter-test-install');
  const built = join(folder.path, 'dist');
  const home = join(folder.path, 'home');

  const install = (env: Record<string, string> = {}) =>
    $`bun ${join(import.meta.dir, 'install-binary.ts')} --from ${built}`
      .env({ PATH: process.env['PATH'] ?? '', HOME: home, ...env })
      .nothrow()
      .quiet();

  return { folder, built, home, install };
}

test('it copies the binary and its library out of the build folder and links bun bin to the copy', async () => {
  const ctx = setupTest();

  writeTreeFiles(ctx.built, {
    mindbutter: 'binary v1',
    'lib/libonnxruntime.so.1': 'library v1',
  });

  writeTreeFiles(ctx.home, {
    '.bun/bin/mindbutter': {
      symlink: '../install/global/node_modules/@mindbutter/cli/src/main.ts',
    },
  });

  const result = await ctx.install();

  const appDir = join(ctx.home, '.local/share/mindbutter/app');

  expect([
    result.exitCode,
    readlinkSync(join(ctx.home, '.bun/bin/mindbutter')),
    await Bun.file(join(appDir, 'mindbutter')).text(),
    await Bun.file(join(appDir, 'lib/libonnxruntime.so.1')).text(),
  ]).toStrictEqual([0, join(appDir, 'mindbutter'), 'binary v1', 'library v1']);
});

test('it installs under $XDG_DATA_HOME and links in $BUN_INSTALL/bin when both are set', async () => {
  const ctx = setupTest();

  writeTreeFiles(ctx.built, { mindbutter: 'binary v1', 'lib/libonnxruntime.so.1': 'library v1' });

  const dataHome = join(ctx.folder.path, 'data');
  const bunHome = join(ctx.folder.path, 'bun');

  const result = await ctx.install({ XDG_DATA_HOME: dataHome, BUN_INSTALL: bunHome });

  expect([result.exitCode, readlinkSync(join(bunHome, 'bin/mindbutter'))]).toStrictEqual([
    0,
    join(dataHome, 'mindbutter/app/mindbutter'),
  ]);
});

test('it refuses with exit code 1 and names the build command when the build folder has no binary', async () => {
  const ctx = setupTest();

  writeTreeFiles(ctx.built, { 'lib/libonnxruntime.so.1': 'library v1' });

  const result = await ctx.install();

  expect([result.exitCode, result.stderr.toString()]).toStrictEqual([
    1,
    `${ctx.built} has no mindbutter. Run \`bun run build\` first.\n`,
  ]);
});
