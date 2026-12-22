import { expect, onTestFinished, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from '@logtape/logtape';
import { buildMockStoredVersion } from '@mindbutter/decisions/test-utils/build-mock-stored-version';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { createSQLiteStore } from './create-sqlite-store.ts';
import { openReadOnlySQLiteStore } from './open-read-only-sqlite-store.ts';
import { createTestStoreDatabase } from './test-utils/create-test-store-database.ts';
import { startStoreLock } from './test-utils/start-store-lock.ts';

test('it reports a missing file and does not create it', () => {
  const folder = createTempDir('mindbutter-test-readonly');
  const path = join(folder.path, 'missing.db');
  const opening = openReadOnlySQLiteStore(path, 0, getLogger(['mindbutter', 'store']));

  expect([opening, existsSync(path)]).toStrictEqual([{ kind: 'missing' }, false]);
});

test('it reads the latest versions that another connection wrote', async () => {
  const path = await createTestStoreDatabase();
  const writer = await createSQLiteStore(path, getLogger(['mindbutter', 'store']));

  onTestFinished(async () => {
    await writer.close();
  });

  await writer.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

  const opening = openReadOnlySQLiteStore(path, 0, getLogger(['mindbutter', 'store']));

  invariant(opening.kind === 'opened');

  onTestFinished(async () => {
    await opening.close();
  });

  const latest = await opening.store.readLatest();

  expect(latest.map((version) => version.decisionID)).toStrictEqual(['dec_mock0001']);
});

test('it stops waiting for a locked file after the time its caller sets', async () => {
  const path = await createTestStoreDatabase();

  await startStoreLock(path);

  const opening = openReadOnlySQLiteStore(path, 50, getLogger(['mindbutter', 'store']));

  invariant(opening.kind === 'opened');

  onTestFinished(async () => {
    await opening.close();
  });

  const startedAtMs = performance.now();

  const [read] = await Promise.allSettled([opening.store.readLatest()]);

  const waitedMs = performance.now() - startedAtMs;

  expect([read, waitedMs < 1000]).toMatchObject([
    { status: 'rejected', reason: { code: 'SQLITE_BUSY' } },
    true,
  ]);
});

test('it refuses a write', async () => {
  const path = await createTestStoreDatabase();

  const opening = openReadOnlySQLiteStore(path, 0, getLogger(['mindbutter', 'store']));

  invariant(opening.kind === 'opened');

  onTestFinished(async () => {
    await opening.close();
  });

  const write = opening.store.transact((tx) =>
    tx.appendVersion(buildMockStoredVersion(), 'hash-1'),
  );

  await expect(write).rejects.toThrow();
});
