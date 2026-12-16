import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import invariant from 'tiny-invariant';
import { buildCountingIDSource } from '../test-utils/build-counting-id-source.ts';
import { buildDecisionSeeder } from '../test-utils/build-decision-seeder.ts';
import { buildFakeDecisionStore } from '../test-utils/build-fake-decision-store.ts';
import { buildMockCorrectInput } from '../test-utils/build-mock-correct-input.ts';
import { buildMockRetractInput } from '../test-utils/build-mock-retract-input.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { buildStubWorkspace } from '../test-utils/build-stub-workspace.ts';
import type { WorkspaceRead } from '../types.ts';
import { correctDecision } from './correct-decision.ts';
import { retractDecision } from './retract-decision.ts';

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

test('it appends a corrected version with the changes and the reason', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  ctx.clock.advance(60_000);

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: recorded.decisionID,
      changes: { title: 'New title' },
      reason: 'typo',
      agent: 'codex',
    }),
  );

  const versions = await ctx.store.readDecision(recorded.decisionID);

  const [first, second] = versions;

  invariant(first !== undefined, 'the decision has version 1');

  expect([result, second]).toStrictEqual([
    { kind: 'corrected', decisionID: 'dec_1', version: 2 },
    {
      ...first,
      version: 2,
      title: 'New title',
      change: { kind: 'corrected', reason: 'typo' },
      writer: {
        cwd: '/home/ada/src/kite',
        sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
        agent: 'codex',
        writtenAt: '2026-05-28T20:27:40.000Z',
      },
    },
  ]);
});

test('it keeps the latest where, though the corrector runs elsewhere', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: recorded.decisionID, cwd: '/tmp/notes', sessionID: 's9' }),
  );

  const versions = await ctx.store.readDecision(recorded.decisionID);

  expect(versions[1]?.where).toStrictEqual(versions[0]?.where);
});

test('it fixes where when the changes set it', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const where = buildMockWhere({ repo: 'github.com/acme/other', branch: 'main' });

  await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: recorded.decisionID, changes: { where } }),
  );

  const versions = await ctx.store.readDecision(recorded.decisionID);

  expect(versions[1]?.where).toStrictEqual(where);
});

test('it refuses an unknown decision', async () => {
  const ctx = setupTest();

  const result = await correctDecision(ctx, buildMockCorrectInput({ decisionID: 'dec_zz' }));

  expect(result).toStrictEqual({ kind: 'not-found', decisionID: 'dec_zz' });
});

test('it refuses a version that is no longer the latest', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  await correctDecision(ctx, buildMockCorrectInput({ decisionID: recorded.decisionID }));

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: recorded.decisionID, reason: 'again' }),
  );

  expect(result).toStrictEqual({ kind: 'stale-version', decisionID: 'dec_1', current: 2 });
});

test('it refuses a retracted decision unless the correction restores it', async () => {
  const ctx = setupTest();

  const retracted = await ctx.seed.retractedDecision();

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: retracted.decisionID, version: retracted.version }),
  );

  expect(result).toStrictEqual({ kind: 'needs-restore', decisionID: 'dec_1' });
});

test('it restores a retracted decision with restore', async () => {
  const ctx = setupTest();

  const retracted = await ctx.seed.retractedDecision();

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: retracted.decisionID,
      version: retracted.version,
      restore: true,
    }),
  );

  const [latest] = await ctx.store.readLatest();

  expect([result, latest?.change]).toStrictEqual([
    { kind: 'corrected', decisionID: 'dec_1', version: 3 },
    { kind: 'corrected', reason: expect.any(String) },
  ]);
});

test('it refuses a link to an unknown decision', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: recorded.decisionID, changes: { replaces: ['dec_zz'] } }),
  );

  expect(result).toStrictEqual({ kind: 'not-found', decisionID: 'dec_zz' });
});

test('it refuses a new link to a decision the corrected one does not cover', async () => {
  const ctx = setupTest();

  const wide = await ctx.seed.decision({ holds: 'everywhere', sessionID: 's2' });
  const narrow = await ctx.seed.decision({ holds: 'repo', sessionID: 's3' });

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: narrow.decisionID,
      changes: { replaces: [wide.decisionID] },
    }),
  );

  expect(result).toStrictEqual({ kind: 'replaces-wider', decisionID: wide.decisionID });
});

test('it refuses to narrow a decision below a replacement of it', async () => {
  const ctx = setupTest();

  const old = await ctx.seed.decision({ holds: 'repo', sessionID: 's2' });

  await ctx.seed.decision({ holds: 'repo', replaces: [old.decisionID], sessionID: 's3' });

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: old.decisionID, changes: { holds: 'everywhere' } }),
  );

  expect(result).toStrictEqual({ kind: 'replaces-wider', decisionID: old.decisionID });
});

test('it allows widening a decision whose replacer is retracted', async () => {
  const ctx = setupTest();

  const old = await ctx.seed.decision({ holds: 'repo', sessionID: 's2' });

  const replacer = await ctx.seed.decision({
    holds: 'repo',
    replaces: [old.decisionID],
    sessionID: 's3',
  });

  await retractDecision(
    ctx,
    buildMockRetractInput({ decisionID: replacer.decisionID, version: replacer.version }),
  );

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: old.decisionID, changes: { holds: 'everywhere' } }),
  );

  expect(result).toMatchObject({ kind: 'corrected' });
});

test('it refuses a link that would close a cycle', async () => {
  const ctx = setupTest();

  const first = await ctx.seed.decision({ sessionID: 's2' });
  const second = await ctx.seed.decision({ replaces: [first.decisionID], sessionID: 's3' });

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: first.decisionID,
      changes: { replaces: [second.decisionID] },
    }),
  );

  expect(result).toStrictEqual({
    kind: 'replaces-cycle',
    decisionIDs: [first.decisionID, second.decisionID],
  });
});

test('it refuses a link that closes a cycle through a retracted decision', async () => {
  const ctx = setupTest();

  const first = await ctx.seed.decision({ sessionID: 's2' });
  const second = await ctx.seed.decision({ replaces: [first.decisionID], sessionID: 's3' });

  await retractDecision(
    ctx,
    buildMockRetractInput({ decisionID: second.decisionID, version: second.version }),
  );

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: first.decisionID,
      changes: { replaces: [second.decisionID] },
    }),
  );

  expect(result).toMatchObject({ kind: 'replaces-cycle' });
});

test('it refuses a decision that replaces itself', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: recorded.decisionID,
      changes: { replaces: [recorded.decisionID] },
    }),
  );

  expect(result).toStrictEqual({ kind: 'replaces-cycle', decisionIDs: ['dec_1'] });
});

test('it refuses a repo decision whose where has no repo, with the first writer cwd', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision({ holds: 'session', cwd: '/tmp/notes' });

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: recorded.decisionID,
      cwd: '/home/ada/src/kite',
      changes: { holds: 'repo' },
    }),
  );

  expect(result).toStrictEqual({ kind: 'no-repo', cwd: '/tmp/notes' });
});

test('it refuses a branch decision whose where has no branch', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision({ holds: 'repo' });

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: recorded.decisionID,
      changes: { holds: 'branch', where: buildMockWhere({ branch: null }) },
    }),
  );

  expect(result).toStrictEqual({ kind: 'no-branch', cwd: '/home/ada/src/kite' });
});

test('it allows fixing where so a repo decision gets its repo', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision({ holds: 'session', cwd: '/tmp/notes' });

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({
      decisionID: recorded.decisionID,
      changes: { holds: 'repo', where: buildMockWhere() },
    }),
  );

  expect(result).toMatchObject({ kind: 'corrected' });
});

test('it reports a retracted decision before a stale version', async () => {
  const ctx = setupTest();

  const retracted = await ctx.seed.retractedDecision();

  const result = await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: retracted.decisionID, version: 1 }),
  );

  expect(result).toMatchObject({ kind: 'needs-restore' });
});

test('it returns the first result for a retried correction and writes nothing more', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const input = buildMockCorrectInput({ decisionID: recorded.decisionID });

  const first = await correctDecision(ctx, input);
  const second = await correctDecision(ctx, input);
  const versions = await ctx.store.readDecision(recorded.decisionID);

  expect([second, versions.length]).toStrictEqual([first, 2]);
});

test('it writes nothing when it refuses', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  await correctDecision(
    ctx,
    buildMockCorrectInput({ decisionID: recorded.decisionID, changes: { replaces: ['dec_zz'] } }),
  );

  const versions = await ctx.store.readDecision(recorded.decisionID);

  expect(versions.length).toBe(1);
});
