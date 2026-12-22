import { expect, onTestFinished, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitFor } from '@zgeoff/testing';
import { createTestStoreDatabase } from './create-test-store-database.ts';
import { startStoreLock } from './start-store-lock.ts';

async function setupTest() {
  return {
    path: await createTestStoreDatabase(),

    // Reads the file on a connection of its own, which waits for no lock.
    countVersions: (path: string): unknown => {
      using sqlite = new Database(path);

      return sqlite.query('SELECT count(*) AS versions FROM decision_versions').get();
    },
  };
}

test('it keeps every other connection from reading the file', async () => {
  const ctx = await setupTest();

  await startStoreLock(ctx.path);

  expect(() => ctx.countVersions(ctx.path)).toThrow('database is locked');
});

test('it lets go of the file after the time the test sets', async () => {
  const ctx = await setupTest();
  const lock = await startStoreLock(ctx.path);

  await lock.releaseAfter(0);

  await waitFor(() => {
    expect(ctx.countVersions(ctx.path)).toStrictEqual({ versions: 0 });
  });
});

test('it lets go of the file when the test finishes', async () => {
  const ctx = await setupTest();

  // createTempDir would remove its folder before the proof below reads the file.
  const folder = mkdtempSync(join(tmpdir(), 'mindbutter-test-lock-'));
  const path = join(folder, 'store.db');

  copyFileSync(ctx.path, path);

  await startStoreLock(path);

  onTestFinished(() => {
    expect(ctx.countVersions(path)).toStrictEqual({ versions: 0 });
  });

  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
});
