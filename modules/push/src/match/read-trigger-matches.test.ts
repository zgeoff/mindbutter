import { expect, test } from 'bun:test';
import { createDecisions } from '@mindbutter/decisions';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildFakeDecisionStore } from '@mindbutter/decisions/test-utils/build-fake-decision-store';
import { buildMockRetractInput } from '@mindbutter/decisions/test-utils/build-mock-retract-input';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildLowercaseTokenizer } from '../test-utils/build-lowercase-tokenizer.ts';
import { readTriggerMatches } from './read-trigger-matches.ts';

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

  return {
    store,
    decisions: createDecisions(deps),
    seed: buildDecisionSeeder(deps),
    where: { repo: 'github.com/acme/kite', branch: 'retry-queue', sessionID: 'session-1' },
  };
}

test('it drops a decision that was retracted after its phrase matched', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ triggers: ['blue door'] });

  const lowercase = buildLowercaseTokenizer();

  const tokenizer = {
    tokenizeTexts: lowercase,
    tokenizePhrases: async (phrases: readonly string[]) => {
      const tokens = await lowercase(phrases);

      await ctx.decisions.retract(buildMockRetractInput({ decisionID: 'dec_1', version: 1 }));

      return tokens;
    },
  };

  const matches = await readTriggerMatches(ctx.store, tokenizer, {
    texts: ['paint the blue door'],
    where: ctx.where,
    alsoDecisionIDs: [],
  });

  expect(matches).toStrictEqual([]);
});
