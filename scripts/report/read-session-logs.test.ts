import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSessionLogs } from './read-session-logs.ts';

async function setupTest() {
  const directory = await mkdtemp(join(tmpdir(), 'mindbutter-report-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  return { directory };
}

test('it reads no logs when there is no state folder', async () => {
  const ctx = await setupTest();
  const logs = await readSessionLogs(join(ctx.directory, 'absent'));

  expect(logs).toStrictEqual([]);
});

test('it reports a log it cannot read and takes a folder with no log as empty', async () => {
  const ctx = await setupTest();

  // a file where the log folder should be can't be listed
  await mkdir(join(ctx.directory, 'broken'));
  await writeFile(join(ctx.directory, 'broken', 'log'), '');
  await mkdir(join(ctx.directory, 'lines-only'));
  await writeFile(join(ctx.directory, 'lines-only', 'lines.json'), '{}');

  const logs = await readSessionLogs(ctx.directory);

  expect(logs).toStrictEqual([
    { sessionID: 'broken', records: [], unreadable: [{ sessionID: 'broken', file: null }] },
    { sessionID: 'lines-only', records: [], unreadable: [] },
  ]);
});
