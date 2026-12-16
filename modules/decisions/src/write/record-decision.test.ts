import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildCountingIDSource } from '../test-utils/build-counting-id-source.ts';
import { buildDecisionSeeder } from '../test-utils/build-decision-seeder.ts';
import { buildFakeDecisionStore } from '../test-utils/build-fake-decision-store.ts';
import { buildMockRecordInput } from '../test-utils/build-mock-record-input.ts';
import { buildStubWorkspace } from '../test-utils/build-stub-workspace.ts';
import type { WorkspaceRead } from '../types.ts';
import { recordDecision } from './record-decision.ts';

function setupTest() {
  const clock = createFakeClock({ startMs: 1_780_000_000_000 });

  const reads: Record<string, WorkspaceRead> = {
    '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'retry-queue' },
  };

  const deps = {
    store: buildFakeDecisionStore(),
    workspace: buildStubWorkspace(reads),
    clock,
    newDecisionID: buildCountingIDSource(),
  };

  return { ...deps, reads, seed: buildDecisionSeeder(deps) };
}

test('it writes version 1 and returns its ID', async () => {
  const ctx = setupTest();

  const result = await recordDecision(ctx, buildMockRecordInput());

  expect(result).toStrictEqual({ kind: 'recorded', decisionID: 'dec_1', version: 1 });
});

test('it stores the version with the writer, the time and where from the place', async () => {
  const ctx = setupTest();
  const input = buildMockRecordInput({ holds: 'session', agent: 'codex' });

  await recordDecision(ctx, input);

  const versions = await ctx.store.readDecision('dec_1');

  expect(versions).toStrictEqual([
    {
      decisionID: 'dec_1',
      version: 1,
      change: { kind: 'recorded' },
      title: input.title,
      decision: input.decision,
      why: input.why,
      rejected: input.rejected,
      holds: 'session',
      replaces: [],
      triggers: input.triggers,
      ownerWords: input.ownerWords,
      writer: {
        cwd: input.cwd,
        sessionID: input.sessionID,
        agent: 'codex',
        writtenAt: '2026-05-28T20:26:40.000Z',
      },
      where: { repo: 'github.com/acme/kite', branch: 'retry-queue', sessionID: input.sessionID },
      transcript: null,
    },
  ]);
});

test('it records a session decision outside a repo with no repo or branch', async () => {
  const ctx = setupTest();

  const result = await recordDecision(
    ctx,
    buildMockRecordInput({ holds: 'session', cwd: '/tmp/notes' }),
  );

  expect(result).toMatchObject({ kind: 'recorded' });
});

test.each(['repo', 'branch'] as const)('it refuses a %s decision outside a repo', async (holds) => {
  const ctx = setupTest();

  const result = await recordDecision(ctx, buildMockRecordInput({ holds, cwd: '/tmp/notes' }));

  expect(result).toStrictEqual({ kind: 'no-repo', cwd: '/tmp/notes' });
});

test('it refuses a branch decision on a detached head', async () => {
  const ctx = setupTest();

  ctx.reads['/home/ada/src/kite'] = { kind: 'repo', repo: 'github.com/acme/kite', branch: null };

  const result = await recordDecision(ctx, buildMockRecordInput({ holds: 'branch' }));

  expect(result).toStrictEqual({ kind: 'no-branch', cwd: '/home/ada/src/kite' });
});

test('it writes nothing when it refuses', async () => {
  const ctx = setupTest();

  await recordDecision(ctx, buildMockRecordInput({ holds: 'repo', cwd: '/tmp/notes' }));

  const latest = await ctx.store.readLatest();

  expect(latest).toStrictEqual([]);
});

test('it refuses a link to an unknown decision', async () => {
  const ctx = setupTest();

  const result = await recordDecision(ctx, buildMockRecordInput({ replaces: ['dec_zz'] }));

  expect(result).toStrictEqual({ kind: 'not-found', decisionID: 'dec_zz' });
});

test('it refuses a link to a decision it does not cover', async () => {
  const ctx = setupTest();

  const wide = await ctx.seed.decision({ holds: 'everywhere', sessionID: 's2' });

  const result = await recordDecision(
    ctx,
    buildMockRecordInput({ holds: 'repo', replaces: [wide.decisionID], sessionID: 's3' }),
  );

  expect(result).toStrictEqual({ kind: 'replaces-wider', decisionID: wide.decisionID });
});

test('it refuses a link that is too wide before a missing repo', async () => {
  const ctx = setupTest();

  const wide = await ctx.seed.decision({ holds: 'everywhere' });

  const result = await recordDecision(
    ctx,
    buildMockRecordInput({ holds: 'repo', cwd: '/tmp/notes', replaces: [wide.decisionID] }),
  );

  expect(result).toMatchObject({ kind: 'replaces-wider' });
});

test('it accepts a link to a decision it covers', async () => {
  const ctx = setupTest();

  const old = await ctx.seed.decision({ holds: 'branch', sessionID: 's2' });

  const result = await recordDecision(
    ctx,
    buildMockRecordInput({ holds: 'repo', replaces: [old.decisionID], sessionID: 's3' }),
  );

  expect(result).toMatchObject({ kind: 'recorded', version: 1 });
});

test('it accepts a link to a decision that is already replaced or retracted', async () => {
  const ctx = setupTest();

  const retracted = await ctx.seed.retractedDecision();

  const result = await recordDecision(
    ctx,
    buildMockRecordInput({ replaces: [retracted.decisionID], sessionID: 's3' }),
  );

  expect(result).toMatchObject({ kind: 'recorded' });
});

test('it returns the first result for the same input and writes nothing more', async () => {
  const ctx = setupTest();

  const first = await recordDecision(ctx, buildMockRecordInput());
  const second = await recordDecision(ctx, buildMockRecordInput());
  const latest = await ctx.store.readLatest();

  expect([second, latest.length]).toStrictEqual([first, 1]);
});

test('it checks the request hash before any other check', async () => {
  const ctx = setupTest();

  const first = await recordDecision(ctx, buildMockRecordInput({ holds: 'repo' }));

  ctx.reads['/home/ada/src/kite'] = { kind: 'no-repo' };

  const second = await recordDecision(ctx, buildMockRecordInput({ holds: 'repo' }));

  expect(second).toStrictEqual(first);
});

test('it records the same words once when two calls overlap', async () => {
  const ctx = setupTest();

  const results = await Promise.all([
    recordDecision(ctx, buildMockRecordInput()),
    recordDecision(ctx, buildMockRecordInput()),
  ]);

  expect(results[0]).toStrictEqual(results[1]);
});

test('it records the same words from another session as another decision', async () => {
  const ctx = setupTest();

  const first = await recordDecision(ctx, buildMockRecordInput({ sessionID: 's1' }));
  const second = await recordDecision(ctx, buildMockRecordInput({ sessionID: 's2' }));

  expect([first, second]).toStrictEqual([
    { kind: 'recorded', decisionID: 'dec_1', version: 1 },
    { kind: 'recorded', decisionID: 'dec_2', version: 1 },
  ]);
});

test('it reads no latest versions when the decision replaces nothing', async () => {
  const ctx = setupTest();
  const real = ctx.store;
  let reads = 0;

  const counting: typeof real = {
    ...real,
    transact: (work) =>
      real.transact((tx) =>
        work({
          ...tx,
          readLatest: () => {
            reads += 1;

            return tx.readLatest();
          },
        }),
      ),
  };

  await recordDecision({ ...ctx, store: counting }, buildMockRecordInput({ replaces: [] }));

  expect(reads).toBe(0);
});
