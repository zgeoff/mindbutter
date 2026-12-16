import { expect, test } from 'bun:test';
import { buildCountingIDSource } from './build-counting-id-source.ts';
import { buildFakeDecisionStore } from './build-fake-decision-store.ts';
import { buildStubWorkspace } from './build-stub-workspace.ts';
import { seedRetractedDecision } from './seed-retracted-decision.ts';

function setupTest() {
  const store = buildFakeDecisionStore();

  const workspace = buildStubWorkspace({
    '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'main' },
  });

  return {
    store,
    workspace,
    clock: { now: () => 1_765_000_000_000 },
    newDecisionID: buildCountingIDSource(),
  };
}

test('it seeds a retracted decision', async () => {
  const ctx = setupTest();

  const written = await seedRetractedDecision(ctx);

  expect(written).toStrictEqual({ kind: 'retracted', decisionID: 'dec_1', version: 2 });
});

test('it keeps the decision text of the record', async () => {
  const ctx = setupTest();

  await seedRetractedDecision(ctx, { title: 'Pin every dependency' });

  const [latest] = await ctx.store.readLatest();

  expect(latest?.title).toBe('Pin every dependency');
});
