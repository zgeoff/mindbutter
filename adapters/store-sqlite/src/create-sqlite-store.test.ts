import { expect, onTestFinished, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { buildMockStoredVersion } from '@mindbutter/decisions/test-utils/build-mock-stored-version';
import { resolveDecisionStoreContract } from '@mindbutter/decisions/test-utils/resolve-decision-store-contract';
import { createSQLiteStore } from './create-sqlite-store.ts';
import { createTestStoreDatabase } from './test-utils/create-test-store-database.ts';

async function setupTest() {
  const path = await createTestStoreDatabase();
  const opened = await createSQLiteStore(path);

  onTestFinished(async () => {
    await opened.close();
  });

  return { path, store: opened.store };
}

test.each(resolveDecisionStoreContract())('#createSQLiteStore %s', async (_title, check) => {
  const ctx = await setupTest();

  await check(ctx.store);
});

test.each([
  ['an update of a version', "UPDATE decision_versions SET title = 'changed'"],
  ['a delete of a version', 'DELETE FROM decision_versions'],
  ['an update of a source', "UPDATE version_sources SET tool_use_id = 'toolu_2'"],
  ['a delete of a source', 'DELETE FROM version_sources'],
])('it refuses %s, so the history is append-only', async (_label, statement) => {
  const ctx = await setupTest();

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
  await ctx.store.attachSource('dec_mock0001', 1, { path: '/tmp/s.jsonl', toolUseID: 'toolu_1' });

  const raw = new Database(ctx.path);

  onTestFinished(() => {
    raw.close();
  });

  expect(() => raw.run(statement)).toThrow(/append-only/u);
});

test.each([
  [
    'a version that reuses a request hash',
    [
      'CREATE TEMP TABLE copied AS SELECT * FROM decision_versions',
      "UPDATE copied SET decision_id = 'dec_other'",
    ],
    'INSERT OR REPLACE INTO decision_versions SELECT * FROM copied',
  ],
  [
    'a source of a version that has one',
    [],
    "INSERT OR REPLACE INTO version_sources VALUES ('dec_mock0001', 1, '/tmp/b.jsonl', 'toolu_2')",
  ],
])(
  'it refuses a replacing insert of %s on a connection with recursive triggers off',
  async (_label, arrange, statement) => {
    const ctx = await setupTest();

    await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
    await ctx.store.attachSource('dec_mock0001', 1, { path: '/tmp/s.jsonl', toolUseID: 'toolu_1' });

    const raw = new Database(ctx.path);

    onTestFinished(() => {
      raw.close();
    });

    raw.run('PRAGMA recursive_triggers = OFF;');

    for (const step of arrange) {
      raw.run(step);
    }

    expect(() => raw.run(statement)).toThrow(/append-only/u);
  },
);

test('it holds the write lock from the start of a transaction, before the work reads', async () => {
  const ctx = await setupTest();

  const raw = new Database(ctx.path);

  raw.run('PRAGMA busy_timeout = 0;');

  onTestFinished(() => {
    raw.close();
  });

  const attempt = await ctx.store.transact(() => {
    try {
      raw.run('BEGIN IMMEDIATE');
      raw.run('ROLLBACK');

      return Promise.resolve('took the lock');
    } catch (error) {
      return Promise.resolve(String(error));
    }
  });

  expect(attempt).toContain('database is locked');
});

test('it lets another connection read what a transaction committed', async () => {
  const ctx = await setupTest();
  const other = await createSQLiteStore(ctx.path);

  onTestFinished(async () => {
    await other.close();
  });

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

  const versions = await other.store.readDecision('dec_mock0001');

  expect(versions.length).toBe(1);
});

test('it reads none of a write that another connection commits while a snapshot is open', async () => {
  const ctx = await setupTest();
  const other = await createSQLiteStore(ctx.path);

  onTestFinished(async () => {
    await other.close();
  });

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

  const read = await ctx.store.readSnapshot(async (snapshot) => {
    const versions = await snapshot.readDecision('dec_mock0001');

    await other.store.transact((tx) =>
      tx.appendVersion(buildMockStoredVersion({ version: 2 }), 'hash-2'),
    );

    const latest = await snapshot.readLatest();

    return { versions: versions.length, latest: latest.map((version) => version.version) };
  });

  expect(read).toStrictEqual({ versions: 1, latest: [1] });
});

test('it keeps the stored versions when the database is opened again', async () => {
  const ctx = await setupTest();

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

  const reopened = await createSQLiteStore(ctx.path);

  onTestFinished(async () => {
    await reopened.close();
  });

  const latest = await reopened.store.readLatest();

  expect(latest.map((version) => version.decisionID)).toStrictEqual(['dec_mock0001']);
});
