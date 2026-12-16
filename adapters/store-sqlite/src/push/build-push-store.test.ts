import { expect, onTestFinished, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { getLogger } from '@logtape/logtape';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildMockStoredVersion } from '@mindbutter/decisions/test-utils/build-mock-stored-version';
import { buildMockWhere } from '@mindbutter/decisions/test-utils/build-mock-where';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { buildMockLoggedCheck } from '@mindbutter/push/test-utils/build-mock-logged-check';
import { resolvePushStoreContract } from '@mindbutter/push/test-utils/resolve-push-store-contract';
import { createFakeClock } from '@zgeoff/testing/clock';
import { createSQLiteStore } from '../create-sqlite-store.ts';
import { createTestStoreDatabase } from '../test-utils/create-test-store-database.ts';

async function setupTest() {
  const path = await createTestStoreDatabase();
  const opened = await createSQLiteStore(path, getLogger(['mindbutter', 'store']));

  onTestFinished(async () => {
    await opened.close();
  });

  const seed = buildDecisionSeeder({
    store: opened.store,
    workspace: buildStubWorkspace({
      '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'retry-queue' },
    }),
    clock: createFakeClock({ startMs: 1_780_000_000_000 }),
    newDecisionID: buildCountingIDSource(),
  });

  return { path, seed, store: opened.store, pushStore: opened.pushStore };
}

test.each(resolvePushStoreContract())('#createSQLiteStore pushStore %s', async (_title, check) => {
  const ctx = await setupTest();

  await check({ pushStore: ctx.pushStore, decisionStore: ctx.store });
});

test.each([
  ['a plural of a phrase word', ['changelog entry'], 'we wrote three changelog entries'],
  ['a verb form', ['run the tests'], 'running the test suite'],
  ['an upper-case word', ['release notes'], 'RELEASE NOTES are due'],
  ['an accented letter', ['cafe menu'], 'the café menu'],
])('it matches by stems: %s', async (_name, triggers, text) => {
  const ctx = await setupTest();

  await ctx.seed.decision({ triggers });

  const matches = await ctx.pushStore.matchTriggers([text], buildMockWhere(), []);

  expect(matches.map((match) => match.phrases)).toStrictEqual([triggers]);
});

test.each([
  ['words of another stem', 'changelog entry', 'a changelog entity'],
  ['words out of order', 'changelog entry', 'an entry in the changelog'],
  ['a word between them', 'changelog entry', 'the changelog new entry'],
])('it does not match %s', async (_name, trigger, text) => {
  const ctx = await setupTest();

  await ctx.seed.decision({ triggers: [trigger] });

  const matches = await ctx.pushStore.matchTriggers([text], buildMockWhere(), []);

  expect(matches).toStrictEqual([]);
});

test('it matches a phrase that holds a quote or a query operator as plain words', async () => {
  const ctx = await setupTest();

  await ctx.seed.decision({ triggers: ['"NEAR" or (x)'] });

  const matches = await ctx.pushStore.matchTriggers(['say near or x'], buildMockWhere(), []);

  expect(matches).toHaveLength(1);
});

test('it keeps two calls that overlap apart', async () => {
  const ctx = await setupTest();

  await ctx.seed.decision({ title: 'First', triggers: ['changelog entry'] });
  await ctx.seed.decision({ title: 'Second', triggers: ['release notes'] });

  const [first, second] = await Promise.all([
    ctx.pushStore.matchTriggers(['a changelog entry'], buildMockWhere(), []),
    ctx.pushStore.matchTriggers(['the release notes'], buildMockWhere(), []),
  ]);

  expect([first.map((match) => match.title), second.map((match) => match.title)]).toStrictEqual([
    ['First'],
    ['Second'],
  ]);
});

test('it keeps the cursor and the log after the database is opened again', async () => {
  const ctx = await setupTest();

  await ctx.pushStore.commitCheck(buildMockLoggedCheck({ sessionID: 's1', to: 300 }), 0);

  const reopened = await createSQLiteStore(ctx.path, getLogger(['mindbutter', 'store']));

  onTestFinished(async () => {
    await reopened.close();
  });

  const cursor = await reopened.pushStore.readCursor(
    's1',
    '/home/ada/.claude/projects/kite/6c1e0b9a.jsonl',
  );

  expect(cursor).toBe(300);
});

test.each([
  [
    'a check of an unknown moment',
    "INSERT INTO push_checks VALUES ('c', 's', '/', 'turn', 'p', 0, 1, 1)",
  ],
  [
    'a check that ends before it starts',
    "INSERT INTO push_checks VALUES ('c', 's', '/', 'tool', 'p', 5, 1, 1)",
  ],
  [
    'a match of an unknown check',
    "INSERT INTO push_matches VALUES ('none', 'dec_1', 1, 'p', 'pushed')",
  ],
])('it refuses %s', async (_name, statement) => {
  const ctx = await setupTest();

  const raw = new Database(ctx.path);

  raw.run('PRAGMA foreign_keys = ON;');

  onTestFinished(() => {
    raw.close();
  });

  expect(() => raw.run(statement)).toThrow();
});

test('it matches the phrases of 10,000 decisions within 200 ms once their stems are known, and within 500 ms before', async () => {
  const ctx = await setupTest();

  const base = buildMockStoredVersion({ triggers: [] });

  await ctx.store.transact(async (tx) => {
    for (let index = 0; index < 10_000; index += 1) {
      await tx.appendVersion(
        {
          ...base,
          decisionID: `dec_${index}`,
          triggers: [`widget${index} alpha`, `gadget${index} beta`],
        },
        `hash-${index}`,
      );
    }
  });

  const texts = ['We wrote widget77 alpha into the gadget9 beta notes. '.repeat(500)];
  const timings: number[] = [];

  for (let call = 0; call < 2; call += 1) {
    const startedMs = performance.now();

    await ctx.pushStore.matchTriggers(texts, buildMockWhere(), []);

    timings.push(performance.now() - startedMs);
  }

  expect(timings.map((timing) => timing < 500)).toStrictEqual([true, true]);
  expect(timings[1]).toBeLessThan(200);
});
