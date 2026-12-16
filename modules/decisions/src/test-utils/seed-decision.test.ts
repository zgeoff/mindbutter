import { expect, test } from 'bun:test';
import { buildCountingIDSource } from './build-counting-id-source.ts';
import { buildFakeDecisionStore } from './build-fake-decision-store.ts';
import { buildStubWorkspace } from './build-stub-workspace.ts';
import { seedDecision } from './seed-decision.ts';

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

test('it seeds a current decision', async () => {
  const ctx = setupTest();

  const written = await seedDecision(ctx);

  expect(written).toStrictEqual({ kind: 'recorded', decisionID: 'dec_1', version: 1 });
});

test('it applies the input to the decision', async () => {
  const ctx = setupTest();

  await seedDecision(ctx, { title: 'Pin every dependency' });

  const [latest] = await ctx.store.readLatest();

  expect(latest?.title).toBe('Pin every dependency');
});
