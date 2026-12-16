import { expect, onTestFinished, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { getLogger } from '@logtape/logtape';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildMockWhere } from '@mindbutter/decisions/test-utils/build-mock-where';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { buildMockCommitGuard } from '@mindbutter/push/test-utils/build-mock-commit-guard';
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

  expect([
    first.map((match) => match.decisionID),
    second.map((match) => match.decisionID),
  ]).toStrictEqual([['dec_1'], ['dec_2']]);
});

test('it keeps the cursor and the log after the database is opened again', async () => {
  const ctx = await setupTest();

  await ctx.pushStore.commitCheck(
    buildMockLoggedCheck({
      sessionID: 's1',
      source: {
        transcriptPath: '/home/ada/.claude/projects/kite/6c1e0b9a.jsonl',
        from: 0,
        to: 300,
      },
    }),
    buildMockCommitGuard(),
  );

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
  ['a check of an unknown moment', "('c', 's', '/', 'turn', 'p', 0, 1, NULL, 1)", /CHECK/u],
  ['a check that ends before it starts', "('c', 's', '/', 'tool', 'p', 5, 1, NULL, 1)", /CHECK/u],
  [
    'a check with a path and no range',
    "('c', 's', '/', 'tool', 'p', NULL, NULL, NULL, 1)",
    /CHECK/u,
  ],
  [
    'a prompt check with a transcript and no prompt offset',
    "('c', 's', '/', 'prompt', 'p', 0, 1, NULL, 1)",
    /CHECK/u,
  ],
  ['a tool check with a prompt offset', "('c', 's', '/', 'tool', 'p', 0, 1, 1, 1)", /CHECK/u],
])('it refuses %s', async (_name, values, error) => {
  const ctx = await setupTest();

  const raw = new Database(ctx.path);

  onTestFinished(() => {
    raw.close();
  });

  expect(() =>
    raw.run(
      `INSERT INTO push_checks (id, session_id, cwd, moment, transcript_path, from_offset, to_offset, prompt_offset, at) VALUES ${values}`,
    ),
  ).toThrow(error);
});

test('it refuses a match of an unknown check', async () => {
  const ctx = await setupTest();

  const raw = new Database(ctx.path);

  raw.run('PRAGMA foreign_keys = ON;');

  onTestFinished(() => {
    raw.close();
  });

  expect(() =>
    raw.run("INSERT INTO push_matches VALUES ('none', 'dec_1', 1, 'p', 'pushed')"),
  ).toThrow(/FOREIGN KEY/u);
});

test('it counts the words of a phrase as SQLite tokenizes them, a decomposed accent included', async () => {
  const ctx = await setupTest();

  await ctx.seed.decision({ triggers: ['résume review'] });

  const matches = await ctx.pushStore.matchTriggers(['my résume review'], buildMockWhere(), []);

  expect(matches.map((match) => match.wordCounts)).toStrictEqual([new Map([['résume review', 2]])]);
});

test.each([
  ['a plural', 'paint the Blue Doors today', 'blue door', { textIndex: 0, start: 10, end: 20 }],
  [
    'an accented word',
    'my résumé reviews are due',
    'resume review',
    { textIndex: 0, start: 3, end: 17 },
  ],
])('it finds a phrase by its stems in %s', async (_name, text, phrase, span) => {
  const ctx = await setupTest();
  const found = await ctx.pushStore.readPhraseSpan([text], phrase);

  expect(found).toStrictEqual(span);
});
