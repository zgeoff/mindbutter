import { expect, test } from 'bun:test';
import { createDecisions } from '@mindbutter/decisions';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildFakeDecisionStore } from '@mindbutter/decisions/test-utils/build-fake-decision-store';
import { buildMockRetractInput } from '@mindbutter/decisions/test-utils/build-mock-retract-input';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import { readDecisionTexts } from './read-decision-texts.ts';

function setupTest() {
  const store = buildFakeDecisionStore();

  const deps = {
    store,
    workspace: buildStubWorkspace({
      '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'retry-queue' },
    }),
    clock: createFakeClock({ startMs: 1_780_000_000_000 }),
    newDecisionID: buildCountingIDSource(),
  };

  return { store, decisions: createDecisions(deps), seed: buildDecisionSeeder(deps) };
}

test('it reads the title, text and reason of a current version', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({
    title: 'Blue doors',
    decision: 'Paint doors blue.',
    why: 'It is calm.',
  });

  const texts = await readDecisionTexts(ctx.store, [{ decisionID: 'dec_1', version: 1 }]);

  expect(texts).toStrictEqual([
    {
      decisionID: 'dec_1',
      version: 1,
      title: 'Blue doors',
      decision: 'Paint doors blue.',
      why: 'It is calm.',
    },
  ]);
});

test('it leaves out a version that was retracted after it matched', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ triggers: ['blue door'] });
  await ctx.decisions.retract(buildMockRetractInput({ decisionID: 'dec_1', version: 1 }));

  const texts = await readDecisionTexts(ctx.store, [{ decisionID: 'dec_1', version: 1 }]);

  expect(texts).toStrictEqual([]);
});
