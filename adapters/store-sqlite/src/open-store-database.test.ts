import { expect, onTestFinished, test } from 'bun:test';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { openStoreDatabase } from './open-store-database.ts';
import { createTestStoreDatabase } from './test-utils/create-test-store-database.ts';
import { startStoreLock } from './test-utils/start-store-lock.ts';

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

test('it waits for a lock that another process lets go of while the file opens', async () => {
  const path = await createTestStoreDatabase();
  const lock = await startStoreLock(path);

  await lock.releaseAfter(200);

  const sqlite = await openStoreDatabase(path);

  onTestFinished(() => {
    sqlite.close();
  });

  expect(sqlite.query('PRAGMA journal_mode').get()).toStrictEqual({ journal_mode: 'wal' });
});

test('it creates the tables and the migration record on first use', async () => {
  const folder = createTempDir('open-store');

  const sqlite = await openStoreDatabase(join(folder.path, 'mindbutter.db'));

  onTestFinished(() => {
    sqlite.close();
  });

  const rows = sqlite
    .query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'decision_search_%' ORDER BY name",
    )
    .all();

  expect(rows).toStrictEqual([
    { name: 'decision_search' },
    { name: 'decision_vectors' },
    { name: 'decision_versions' },
    { name: 'kysely_migration' },
    { name: 'kysely_migration_lock' },
    { name: 'push_checks' },
    { name: 'push_cursors' },
    { name: 'push_matches' },
    { name: 'push_session_starts' },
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

  expect(rows).toStrictEqual([
    { name: '0001-decisions' },
    { name: '0002-push' },
    { name: '0003-search' },
  ]);
});

async function setupTest() {
  const folder = createTempDir('open-store');

  const sqlite = await openStoreDatabase(join(folder.path, 'mindbutter.db'));

  onTestFinished(() => {
    sqlite.close();
  });

  const insertVersion = (version: number, requestHash: string, verb: string) => {
    const change = version === 1 ? 'recorded' : 'corrected';
    const reason = version === 1 ? null : 'why';

    sqlite
      .query(
        `${verb} INTO decision_versions (decision_id, version, change, reason, title, decision, why,
          holds, rejected, replaces, triggers, owner_words, where_repo, where_branch,
          where_session_id, agent, cwd, session_id, request_hash, written_at)
        VALUES ('dec_a', ?, ?, ?, 't', 'd', 'w', 'repo', '[]', '[]', '[]', 'words', 'r', 'b', 's',
          'a', '/c', 's', ?, 1)`,
      )
      .run(version, change, reason, requestHash);
  };

  insertVersion(1, 'hash_1', 'INSERT');

  return { sqlite, insertVersion };
}

test('it refuses a replacing insert that would rewrite a source', async () => {
  const ctx = await setupTest();

  const attach = (path: string) =>
    ctx.sqlite
      .query("INSERT OR REPLACE INTO version_sources VALUES ('dec_a', 1, ?, 'tool_1')")
      .run(path);

  attach('first');

  expect(() => attach('second')).toThrow('version_sources is append-only');
});

test('it refuses a replacing insert that would drop a version through its request hash', async () => {
  const ctx = await setupTest();

  expect(() => {
    ctx.insertVersion(2, 'hash_1', 'INSERT OR REPLACE');
  }).toThrow('decision_versions is append-only');
});
