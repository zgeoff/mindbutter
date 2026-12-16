import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import invariant from 'tiny-invariant';
import { buildCountingIDSource } from '../test-utils/build-counting-id-source.ts';
import { buildDecisionSeeder } from '../test-utils/build-decision-seeder.ts';
import { buildFakeDecisionStore } from '../test-utils/build-fake-decision-store.ts';
import { buildMockRetractInput } from '../test-utils/build-mock-retract-input.ts';
import { buildStubWorkspace } from '../test-utils/build-stub-workspace.ts';
import type { WorkspaceRead } from '../types.ts';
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

test('it appends a retracted version that keeps every field', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  ctx.clock.advance(60_000);

  const result = await retractDecision(
    ctx,
    buildMockRetractInput({
      decisionID: recorded.decisionID,
      reason: 'not the owner',
      agent: 'codex',
    }),
  );

  const versions = await ctx.store.readDecision(recorded.decisionID);

  const [first, second] = versions;

  invariant(first !== undefined, 'the decision has version 1');

  expect([result, second]).toStrictEqual([
    { kind: 'retracted', decisionID: 'dec_1', version: 2 },
    {
      ...first,
      version: 2,
      change: { kind: 'retracted', reason: 'not the owner' },
      writer: {
        cwd: '/home/ada/src/kite',
        sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
        agent: 'codex',
        writtenAt: '2026-05-28T20:27:40.000Z',
      },
    },
  ]);
});

test('it refuses an unknown decision', async () => {
  const ctx = setupTest();

  const result = await retractDecision(ctx, buildMockRetractInput({ decisionID: 'dec_zz' }));

  expect(result).toStrictEqual({ kind: 'not-found', decisionID: 'dec_zz' });
});

test('it refuses a retracted decision as already retracted', async () => {
  const ctx = setupTest();

  const retracted = await ctx.seed.retractedDecision();

  const result = await retractDecision(
    ctx,
    buildMockRetractInput({ decisionID: retracted.decisionID, version: retracted.version }),
  );

  expect(result).toStrictEqual({ kind: 'already-retracted', decisionID: 'dec_1' });
});

test('it refuses a retraction after an earlier call retracted the decision', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  await retractDecision(ctx, buildMockRetractInput({ decisionID: recorded.decisionID }));

  const result = await retractDecision(
    ctx,
    buildMockRetractInput({ decisionID: recorded.decisionID, reason: 'again' }),
  );

  expect(result).toMatchObject({ kind: 'already-retracted' });
});

test('it refuses a stale version of a current decision', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const result = await retractDecision(
    ctx,
    buildMockRetractInput({ decisionID: recorded.decisionID, version: 4 }),
  );

  expect(result).toStrictEqual({ kind: 'stale-version', decisionID: 'dec_1', current: 1 });
});

test('it returns the first result for a retried retraction and writes nothing more', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const input = buildMockRetractInput({ decisionID: recorded.decisionID });

  const first = await retractDecision(ctx, input);
  const second = await retractDecision(ctx, input);
  const versions = await ctx.store.readDecision(recorded.decisionID);

  expect([second, versions.length]).toStrictEqual([first, 2]);
});
