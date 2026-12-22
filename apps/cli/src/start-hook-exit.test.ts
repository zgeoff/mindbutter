import { expect, test } from 'bun:test';
import { startHookExit } from './start-hook-exit.ts';

function setupTest() {
  const calls: unknown[] = [];
  const callbacks: (() => void)[] = [];

  return {
    calls,
    deps: {
      startTimer: (deadlineMs: number, onElapsed: () => void) => {
        calls.push(['timer', deadlineMs]);
        callbacks.push(onElapsed);

        return { elapsed: Promise.resolve(), cancel: () => {} };
      },
      exit: (code: number) => {
        calls.push(['exit', code]);
      },
    },
    elapse: () => {
      for (const onElapsed of callbacks) {
        onElapsed();
      }
    },
  };
}

test('it prints {} and exits 0 at 900 ms when the hook printed nothing', () => {
  const ctx = setupTest();

  startHookExit({
    ...ctx.deps,
    hasWrittenStdout: () => false,
    writeStdout: (text) => {
      ctx.calls.push(['stdout', text]);
    },
  });

  ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['stdout', '{}\n'],
    ['exit', 0],
  ]);
});

test('it exits 0 at 900 ms and prints nothing more when the hook already printed', () => {
  const ctx = setupTest();

  startHookExit({
    ...ctx.deps,
    hasWrittenStdout: () => true,
    writeStdout: (text) => {
      ctx.calls.push(['stdout', text]);
    },
  });

  ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['exit', 0],
  ]);
});

test('it exits 0 at 900 ms when the write of {} fails', () => {
  const ctx = setupTest();

  startHookExit({
    ...ctx.deps,
    hasWrittenStdout: () => false,
    writeStdout: () => {
      throw new Error('stdout is closed');
    },
  });

  ctx.elapse();

  expect(ctx.calls).toStrictEqual([
    ['timer', 900],
    ['exit', 0],
  ]);
});
