import { expect, test } from 'bun:test';
import { startHookExit } from './start-hook-exit.ts';

function setupTest(hasWritten: boolean, writeStdout: (text: string) => void = () => {}) {
  const calls: unknown[] = [];
  const deadline = Promise.withResolvers<void>();

  startHookExit({
    startTimer: (deadlineMs) => {
      calls.push(['timer', deadlineMs]);

      return { elapsed: deadline.promise, cancel: () => {} };
    },
    hasWrittenStdout: () => hasWritten,
    writeStdout: (text) => {
      calls.push(['stdout', text]);

      writeStdout(text);
    },
    exit: (code) => {
      calls.push(['exit', code]);
    },
  });

  return {
    calls,
    elapse: async () => {
      deadline.resolve();

      await deadline.promise;

      await Promise.resolve();
    },
  };
}

test('it prints {} and exits 0 at 900 ms when the hook printed nothing', async () => {
  const ctx = setupTest(false);

  await ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['stdout', '{}\n'],
    ['exit', 0],
  ]);
});

test('it exits 0 at 900 ms and prints nothing more when the hook already printed', async () => {
  const ctx = setupTest(true);

  await ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['exit', 0],
  ]);
});

test('it exits 0 at 900 ms when the write of {} fails', async () => {
  const ctx = setupTest(false, () => {
    throw new Error('stdout is closed');
  });

  await ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['stdout', '{}\n'],
    ['exit', 0],
  ]);
});
