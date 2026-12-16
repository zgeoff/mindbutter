import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildCountingIDSource } from '../test-utils/build-counting-id-source.ts';
import { buildDecisionSeeder } from '../test-utils/build-decision-seeder.ts';
import { buildFakeDecisionStore } from '../test-utils/build-fake-decision-store.ts';
import { buildStubWorkspace } from '../test-utils/build-stub-workspace.ts';
import { listDecisions } from './list-decisions.ts';
import { readIndex } from './read-index.ts';
import { readSearch } from './read-search.ts';

function setupTest() {
  const deps = {
    store: buildFakeDecisionStore(),
    workspace: buildStubWorkspace({
      '/home/ada/src/kite': {
        kind: 'repo',
        repo: 'github.com/acme/kite',
        branch: 'retry-queue',
      },
    }),
    clock: createFakeClock({ startMs: 1_780_000_000_000 }),
    newDecisionID: buildCountingIDSource(),
  };

  return { ...deps, seed: buildDecisionSeeder(deps) };
}

test('#listDecisions lists every current decision with no place', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ title: 'First' });
  await ctx.seed.decision({ title: 'Second', sessionID: 's2' });

  const result = await listDecisions(ctx, {});

  expect(result.decisions.map((summary) => summary.title)).toStrictEqual(['First', 'Second']);
});

test('#listDecisions leaves out a decision that holds only in another session', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ title: 'Mine', holds: 'session' });
  await ctx.seed.decision({ title: 'Theirs', holds: 'session', sessionID: 's2' });

  const result = await listDecisions(ctx, {
    place: { cwd: '/home/ada/src/kite', sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40' },
  });

  expect(result.decisions.map((summary) => summary.title)).toStrictEqual(['Mine']);
});

test('#readSearch finds a decision by a word of its title', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ title: 'Release notes name each change' });

  const result = await readSearch(ctx, {
    place: { cwd: '/home/ada/src/kite', sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40' },
    query: 'release',
  });

  expect(result).toMatchObject({
    searchMode: 'keyword',
    unencoded: 0,
    hits: [{ decisionID: 'dec_1', holdsHere: true }],
  });
});

test('#readIndex lists the decisions that hold at the place', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ title: 'Release notes name each change' });

  const result = await readIndex(ctx, {
    cwd: '/home/ada/src/kite',
    sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
  });

  expect(result).toMatchObject({ shown: 1, dropped: 0 });
});
