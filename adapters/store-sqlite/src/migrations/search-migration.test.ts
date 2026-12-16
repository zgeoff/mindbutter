import { expect, onTestFinished, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { getLogger } from '@logtape/logtape';
import { buildMockStoredVersion } from '@mindbutter/decisions/test-utils/build-mock-stored-version';
import { createTempDir } from '@zgeoff/testing/fs';
import { createSQLiteStore } from '../create-sqlite-store.ts';

test('it indexes the decisions that a database held before it had the search tables', async () => {
  const folder = createTempDir('search-migration');
  const path = join(folder.path, 'store.db');
  const logger = getLogger(['mindbutter', 'store']);

  const first = await createSQLiteStore(path, logger);

  await first.store.transact(async (tx) => {
    await tx.appendVersion(
      buildMockStoredVersion({ title: 'Heron plan', triggers: ['bird feeder'] }),
      'hash-1',
    );

    await tx.appendVersion(
      buildMockStoredVersion({
        version: 2,
        title: 'Otter plan',
        rejected: [{ option: 'raise a stoat', why: 'too wild' }],
        triggers: ['bird feeder'],
        change: { kind: 'corrected', reason: 'renamed' },
      }),
      'hash-2',
    );
  });

  await first.close();

  const raw = new Database(path);

  raw.run('DROP TABLE decision_search');
  raw.run('DROP TABLE decision_vectors');
  raw.run("DELETE FROM kysely_migration WHERE name = '0003-search'");
  raw.close();

  const reopened = await createSQLiteStore(path, logger);

  onTestFinished(async () => {
    await reopened.close();
  });

  const found = await Promise.all(
    ['otter', 'heron', 'feeder', 'stoat'].map(async (word) => {
      const matches = await reopened.store.readKeywordMatches(word, ['dec_mock0001']);

      return matches.length;
    }),
  );

  expect(found).toStrictEqual([1, 0, 1, 1]);
});
