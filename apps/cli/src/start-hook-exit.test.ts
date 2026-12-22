import { expect, test } from 'bun:test';
import { startHookExit } from './start-hook-exit.ts';

function setupTest() {
  const calls: unknown[] = [];
  const deadline = Promise.withResolvers<void>();

  return {
    calls,
    deps: {
      startTimer: (deadlineMs: number) => {
        calls.push(['timer', deadlineMs]);

        return { elapsed: deadline.promise, cancel: () => {} };
      },
      exit: (code: number) => {
        calls.push(['exit', code]);
      },
    },
    elapse: async () => {
      deadline.resolve();

      await deadline.promise;

      await Promise.resolve();
    },
  };
}

test('it prints {} and exits 0 at 900 ms when the hook printed nothing', async () => {
  const ctx = setupTest();

  startHookExit({
    ...ctx.deps,
    hasWrittenStdout: () => false,
    writeStdout: (text) => {
      ctx.calls.push(['stdout', text]);
    },
  });

  await ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['stdout', '{}\n'],
    ['exit', 0],
  ]);
});

test('it exits 0 at 900 ms and prints nothing more when the hook already printed', async () => {
  const ctx = setupTest();

  startHookExit({
    ...ctx.deps,
    hasWrittenStdout: () => true,
    writeStdout: (text) => {
      ctx.calls.push(['stdout', text]);
    },
  });

  await ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['exit', 0],
  ]);
});

test('it exits 0 at 900 ms when the write of {} fails', async () => {
  const ctx = setupTest();

  startHookExit({
    ...ctx.deps,
    hasWrittenStdout: () => false,
    writeStdout: () => {
      throw new Error('stdout is closed');
    },
  });

  await ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['exit', 0],
  ]);
});
