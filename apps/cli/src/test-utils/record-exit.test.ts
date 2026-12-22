import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { z } from 'zod';

function setupTest() {
  const folder = createTempDir('mindbutter-test-exit');
  const exitFile = join(folder.path, 'exit.json');

  const runWithRecorder = async (script: string) => {
    const child = Bun.spawn(['bun', '--preload', './src/test-utils/record-exit.ts', '-e', script], {
      cwd: join(import.meta.dir, '..', '..'),
      env: { PATH: process.env['PATH'] ?? '', MINDBUTTER_TEST_EXIT_FILE: exitFile },
    });

    const exitCode = await child.exited;
    const exitText = await Bun.file(exitFile).text();

    return {
      exitCode,
      exit: z
        .object({ ranMs: z.number(), lastResortExit: z.boolean() })
        .parse(JSON.parse(exitText)),
    };
  };

  return { runWithRecorder };
}

test('it records the ms the process ran by its own clock, and no last-resort exit, when the process ends by itself', async () => {
  const ctx = setupTest();

  const run = await ctx.runWithRecorder('setTimeout(() => process.exit(0), 200)');

  expect([run.exitCode, run.exit.lastResortExit, run.exit.ranMs >= 200]).toStrictEqual([
    0,
    false,
    true,
  ]);
});

test('it records no last-resort exit for a process that exits from a folder named like the exit file', async () => {
  const ctx = setupTest();

  const run = await ctx.runWithRecorder(
    String.raw`eval("process.exit(0)\n//# sourceURL=/tmp/start-hook-exit.ts:12:5/cli.ts")`,
  );

  expect([run.exitCode, run.exit.lastResortExit]).toStrictEqual([0, false]);
});

test('it records a last-resort exit when the hook exit timer ends the process', async () => {
  const ctx = setupTest();

  const run = await ctx.runWithRecorder(`
    const { startHookExit } = await import('./src/start-hook-exit.ts');
    const { startTimer } = await import('./src/start-timer.ts');

    startHookExit({
      startTimer: (_deadlineMs, onElapsed) => startTimer(10, onElapsed),
      hasWrittenStdout: () => true,
      writeStdout: () => {},
      exit: (code) => { process.exit(code); },
    });

    await new Promise(() => {});
  `);

  expect([run.exitCode, run.exit.lastResortExit]).toStrictEqual([0, true]);
});
