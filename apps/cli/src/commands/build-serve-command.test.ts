import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts } from '@zgeoff/testing/process';
import { runTestCLI } from '../test-utils/run-test-cli.ts';

function setupTest() {
  const port = claimFreePorts(1).take();
  const folder = createTempDir('mindbutter-test-serve');

  return {
    port,
    env: { MINDBUTTER_DB: join(folder.path, 'mindbutter.db') },
    stop: Promise.withResolvers<void>(),
  };
}

test('it serves the daemon until the stop signal, then stops it', async () => {
  const ctx = setupTest();

  const serving = runTestCLI({
    argv: ['serve'],
    port: ctx.port,
    env: ctx.env,
    waitForStopSignal: () => ctx.stop.promise,
  });

  const listed = await waitFor(async () => {
    const attempt = await runTestCLI({ argv: ['decisions', 'list'], port: ctx.port });

    expect(attempt.exitCode).toBe(0);

    return attempt;
  });

  ctx.stop.resolve();

  const served = await serving;
  const afterStop = await runTestCLI({ argv: ['decisions', 'list'], port: ctx.port });

  expect([listed.exitCode, served.exitCode, served.stdout, afterStop.exitCode]).toStrictEqual([
    0,
    0,
    '{"stopped":true}\n',
    3,
  ]);
});

test('it refuses to serve on a port that is in use', async () => {
  const ctx = setupTest();
  const first = Promise.withResolvers<void>();

  const serving = runTestCLI({
    argv: ['serve'],
    port: ctx.port,
    env: ctx.env,
    waitForStopSignal: () => first.promise,
  });

  await waitFor(async () => {
    const attempt = await runTestCLI({ argv: ['decisions', 'list'], port: ctx.port });

    expect(attempt.exitCode).toBe(0);
  });

  const second = await runTestCLI({
    argv: ['serve'],
    port: ctx.port,
    env: { MINDBUTTER_DB: `${ctx.env.MINDBUTTER_DB}.2` },
  });

  first.resolve();

  await serving;

  expect([second.exitCode, second.stderr]).toStrictEqual([
    3,
    expect.stringContaining('could not start'),
  ]);
});

test('it refuses to serve with a port that is no number', async () => {
  const ctx = setupTest();

  const result = await runTestCLI({
    argv: ['serve'],
    port: ctx.port,
    env: { ...ctx.env, MINDBUTTER_PORT: 'soon' },
  });

  expect(result.exitCode).toBe(2);
});
