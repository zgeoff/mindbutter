import { expect, test } from 'bun:test';
import { chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { startHookLog } from './start-hook-log.ts';

test('it appends one line for each call, with the time, the hook and the reason', async () => {
  const folder = createTempDir('mindbutter-test-hook-log');
  const log = startHookLog({ XDG_STATE_HOME: folder.path });

  await log('post-tool-use', 'the daemon was slow.');
  await log('user-prompt-submit', 'it did not answer\nwithin 1 second.');

  const lines = readFileSync(join(folder.path, 'mindbutter', 'hook.log'), 'utf8').split('\n');

  expect(lines).toStrictEqual([
    expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z post-tool-use the daemon was slow\.$/u),
    expect.stringMatching(
      /^\d{4}-\d\d-\d\dT[\d:.]+Z user-prompt-submit it did not answer within 1 second\.$/u,
    ),
    '',
  ]);
});

test('it does nothing when the environment names no log', async () => {
  const log = startHookLog({});

  await expect(log('post-tool-use', 'a reason')).toResolve();
});

test('it does not throw when the log can not be written', async () => {
  const folder = createTempDir('mindbutter-test-hook-log');

  chmodSync(folder.path, 0o500);

  const log = startHookLog({ XDG_STATE_HOME: folder.path });

  await expect(log('post-tool-use', 'a reason')).toResolve();
});
