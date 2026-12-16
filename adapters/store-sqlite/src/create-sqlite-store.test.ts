import { expect, onTestFinished, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { configureSync, getLogger, resetSync } from '@logtape/logtape';
import type { LogRecord } from '@logtape/logtape';
import { buildMockStoredVersion } from '@mindbutter/decisions/test-utils/build-mock-stored-version';
import { resolveDecisionStoreContract } from '@mindbutter/decisions/test-utils/resolve-decision-store-contract';
import { createSQLiteStore } from './create-sqlite-store.ts';
import { createTestStoreDatabase } from './test-utils/create-test-store-database.ts';

async function setupTest() {
  const records: LogRecord[] = [];

  configureSync({
    reset: true,
    sinks: {
      records: (record) => {
        records.push(record);
      },
    },
    loggers: [
      { category: 'mindbutter', sinks: ['records'], lowestLevel: 'debug' },
      { category: ['logtape', 'meta'], sinks: [] },
    ],
  });

  onTestFinished(() => {
    resetSync();
  });

  const logger = getLogger(['mindbutter', 'store']);

  const path = await createTestStoreDatabase();
  const opened = await createSQLiteStore(path, logger);

  onTestFinished(async () => {
    await opened.close();
  });

  return { path, logger, records, store: opened.store };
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
  const other = await createSQLiteStore(ctx.path, ctx.logger);

  onTestFinished(async () => {
    await other.close();
  });

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

  const versions = await other.store.readDecision('dec_mock0001');

  expect(versions.length).toBe(1);
});

test('it reads none of a write that another connection commits while a snapshot is open', async () => {
  const ctx = await setupTest();
  const other = await createSQLiteStore(ctx.path, ctx.logger);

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

  const reopened = await createSQLiteStore(ctx.path, ctx.logger);

  onTestFinished(async () => {
    await reopened.close();
  });

  const latest = await reopened.store.readLatest();

  expect(latest.map((version) => version.decisionID)).toStrictEqual(['dec_mock0001']);
});

test('it logs each version a transaction commits, with no decision text', async () => {
  const ctx = await setupTest();

  await ctx.store.transact(async (tx) => {
    await tx.appendVersion(buildMockStoredVersion({ version: 1 }), 'hash-1');

    await tx.appendVersion(
      buildMockStoredVersion({ version: 2, change: { kind: 'corrected', reason: 'Wider.' } }),
      'hash-2',
    );
  });

  expect(
    ctx.records.map((record) => ({ level: record.level, properties: record.properties })),
  ).toStrictEqual([
    {
      level: 'info',
      properties: { kind: 'recorded', decisionID: 'dec_mock0001', version: 1 },
    },
    {
      level: 'info',
      properties: { kind: 'corrected', decisionID: 'dec_mock0001', version: 2 },
    },
  ]);
});

test('it logs a source it attaches', async () => {
  const ctx = await setupTest();

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
  await ctx.store.attachSource('dec_mock0001', 1, { path: '/tmp/s.jsonl', toolUseID: 'toolu_1' });

  expect(ctx.records.at(-1)?.properties).toStrictEqual({
    kind: 'source-attached',
    decisionID: 'dec_mock0001',
    version: 1,
  });
});

test('it logs nothing when a version already has its source', async () => {
  const ctx = await setupTest();

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
  await ctx.store.attachSource('dec_mock0001', 1, { path: '/tmp/s.jsonl', toolUseID: 'toolu_1' });

  const before = ctx.records.length;

  await ctx.store.attachSource('dec_mock0001', 1, { path: '/tmp/b.jsonl', toolUseID: 'toolu_2' });

  expect(ctx.records.length).toBe(before);
});

test('it logs an error, and no write, when a transaction rolls back', async () => {
  const ctx = await setupTest();

  const failed = ctx.store.transact(async (tx) => {
    await tx.appendVersion(buildMockStoredVersion(), 'hash-1');

    throw new Error('the work broke');
  });

  await expect(failed).toReject();

  expect(ctx.records.map((record) => record.level)).toStrictEqual(['error']);
});

test('it finds a word by its stem', async () => {
  const ctx = await setupTest();

  await ctx.store.transact((tx) =>
    tx.appendVersion(buildMockStoredVersion({ title: 'Writing entries' }), 'hash-1'),
  );

  const matches = await ctx.store.readKeywordMatches('entry', ['dec_mock0001']);

  expect(matches.map((match) => match.decisionID)).toStrictEqual(['dec_mock0001']);
});

test('it finds nothing by a word of a transaction that rolled back', async () => {
  const ctx = await setupTest();

  const failed = ctx.store.transact(async (tx) => {
    await tx.appendVersion(buildMockStoredVersion({ title: 'Heron plan' }), 'hash-1');

    throw new Error('the work broke');
  });

  await expect(failed).toReject();

  const matches = await ctx.store.readKeywordMatches('heron', ['dec_mock0001']);

  expect(matches).toStrictEqual([]);
});

test('it reads vectors after the database is opened again', async () => {
  const ctx = await setupTest();

  await ctx.store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
  await ctx.store.writeVectors('dec_mock0001', 1, [new Int8Array(256).fill(-7)]);

  const reopened = await createSQLiteStore(ctx.path, ctx.logger);

  onTestFinished(async () => {
    await reopened.close();
  });

  const vectors = await reopened.store.readVectors();

  expect(vectors).toStrictEqual([
    { decisionID: 'dec_mock0001', version: 1, vectors: [new Int8Array(256).fill(-7)] },
  ]);
});
