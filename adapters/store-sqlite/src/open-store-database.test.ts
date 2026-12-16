import { expect, onTestFinished, test } from 'bun:test';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { openStoreDatabase } from './open-store-database.ts';

test('it opens the file in WAL mode with a 5-second busy timeout', async () => {
  const folder = createTempDir('open-store');

  const sqlite = await openStoreDatabase(join(folder.path, 'mindbutter.db'));

  onTestFinished(() => {
    sqlite.close();
  });

  const mode = sqlite.query('PRAGMA journal_mode').get();
  const timeout = sqlite.query('PRAGMA busy_timeout').get();

  expect([mode, timeout]).toStrictEqual([{ journal_mode: 'wal' }, { timeout: 5000 }]);
});

test('it creates the tables and the migration record on first use', async () => {
  const folder = createTempDir('open-store');

  const sqlite = await openStoreDatabase(join(folder.path, 'mindbutter.db'));

  onTestFinished(() => {
    sqlite.close();
  });

  const rows = sqlite
    .query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all();

  expect(rows).toStrictEqual([
    { name: 'decision_versions' },
    { name: 'kysely_migration' },
    { name: 'kysely_migration_lock' },
    { name: 'version_sources' },
  ]);
});

test('it runs no migration twice when the file is opened again', async () => {
  const folder = createTempDir('open-store');
  const path = join(folder.path, 'mindbutter.db');

  const first = await openStoreDatabase(path);

  first.close();

  const sqlite = await openStoreDatabase(path);

  onTestFinished(() => {
    sqlite.close();
  });

  const rows = sqlite.query('SELECT name FROM kysely_migration').all();

  expect(rows).toStrictEqual([{ name: '0001-decisions' }]);
});
