import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';

test('it writes the ms the process ran, by its own clock, when the process exits', async () => {
  const folder = createTempDir('mindbutter-test-exit-time');
  const exitFile = join(folder.path, 'exit-ms');

  const child = Bun.spawn(
    [
      'bun',
      '--preload',
      join(import.meta.dir, 'record-exit-time.ts'),
      '-e',
      'setTimeout(() => {}, 200)',
    ],
    { env: { PATH: process.env['PATH'] ?? '', MINDBUTTER_TEST_EXIT_FILE: exitFile } },
  );

  const exitCode = await child.exited;
  const exitText = await Bun.file(exitFile).text();

  const ranMs = Number(exitText);

  expect([exitCode, ranMs >= 200 && ranMs < 2000]).toStrictEqual([0, true]);
});
