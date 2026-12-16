import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildCountingIDSource } from '../test-utils/build-counting-id-source.ts';
import { buildDecisionSeeder } from '../test-utils/build-decision-seeder.ts';
import { buildFakeDecisionStore } from '../test-utils/build-fake-decision-store.ts';
import { buildStubWorkspace } from '../test-utils/build-stub-workspace.ts';
import type { WorkspaceRead } from '../types.ts';
import { attachSource } from './attach-source.ts';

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

test('it attaches the transcript to a version', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const transcript = { path: '/tmp/session.jsonl', toolUseID: 'toolu_1' };

  const result = await attachSource(ctx, {
    decisionID: recorded.decisionID,
    version: 1,
    transcript,
  });

  const [version] = await ctx.store.readDecision(recorded.decisionID);

  expect([result, version?.transcript]).toStrictEqual([{ kind: 'attached' }, transcript]);
});

test('it keeps the first transcript of a version', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const first = { path: '/tmp/first.jsonl', toolUseID: 'toolu_1' };

  await attachSource(ctx, { decisionID: recorded.decisionID, version: 1, transcript: first });

  await attachSource(ctx, {
    decisionID: recorded.decisionID,
    version: 1,
    transcript: { path: '/tmp/second.jsonl', toolUseID: 'toolu_2' },
  });

  const [version] = await ctx.store.readDecision(recorded.decisionID);

  expect(version?.transcript).toStrictEqual(first);
});

test('it refuses an unknown decision', async () => {
  const ctx = setupTest();

  const result = await attachSource(ctx, {
    decisionID: 'dec_zz',
    version: 1,
    transcript: { path: '/tmp/s.jsonl', toolUseID: 'toolu_1' },
  });

  expect(result).toStrictEqual({ kind: 'not-found', decisionID: 'dec_zz' });
});

test('it refuses a version the decision does not have', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const result = await attachSource(ctx, {
    decisionID: recorded.decisionID,
    version: 2,
    transcript: { path: '/tmp/s.jsonl', toolUseID: 'toolu_1' },
  });

  expect(result).toStrictEqual({ kind: 'not-found', decisionID: 'dec_1' });
});
