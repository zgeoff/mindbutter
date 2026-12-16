import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildCountingIDSource } from '../test-utils/build-counting-id-source.ts';
import { buildDecisionSeeder } from '../test-utils/build-decision-seeder.ts';
import { buildFakeDecisionStore } from '../test-utils/build-fake-decision-store.ts';
import { buildMockCorrectInput } from '../test-utils/build-mock-correct-input.ts';
import { buildMockRetractInput } from '../test-utils/build-mock-retract-input.ts';
import { buildStubWorkspace } from '../test-utils/build-stub-workspace.ts';
import type { WorkspaceRead } from '../types.ts';
import { correctDecision } from '../write/correct-decision.ts';
import { retractDecision } from '../write/retract-decision.ts';
import { readDecision } from './read-decision.ts';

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

test('it reads an unknown decision as not found', async () => {
  const ctx = setupTest();

  const result = await readDecision(ctx, 'dec_zz');

  expect(result).toStrictEqual({ kind: 'not-found', decisionID: 'dec_zz' });
});

test('it reads a current decision with its versions, oldest first, and its source', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const transcript = { path: '/tmp/session.jsonl', toolUseID: 'toolu_1' };

  await ctx.store.attachSource(recorded.decisionID, 1, transcript);

  const result = await readDecision(ctx, recorded.decisionID);

  expect(result).toMatchObject({
    kind: 'found',
    decision: {
      decisionID: 'dec_1',
      where: { repo: 'github.com/acme/kite', branch: 'retry-queue' },
      state: 'current',
      replacedBy: [],
      versions: [{ version: 1, change: { kind: 'recorded' }, transcript }],
    },
  });
});

test('it leaves the decision ID off each version', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();
  const result = await readDecision(ctx, recorded.decisionID);

  const version = result.kind === 'found' ? result.decision.versions[0] : null;

  expect(version).not.toContainKey('decisionID');
});

test('it reads null as the source of a version no hook attached one to', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();
  const result = await readDecision(ctx, recorded.decisionID);

  const transcript = result.kind === 'found' ? result.decision.versions[0]?.transcript : undefined;

  expect(transcript).toBeNull();
});

test('it reads a decision that a current decision replaces as replaced', async () => {
  const ctx = setupTest();

  const old = await ctx.seed.decision({ sessionID: 's2' });
  const replacer = await ctx.seed.decision({ replaces: [old.decisionID], sessionID: 's3' });
  const result = await readDecision(ctx, old.decisionID);

  expect(result).toMatchObject({
    kind: 'found',
    decision: { state: 'replaced', replacedBy: [replacer.decisionID] },
  });
});

test('it reads a retracted decision as retracted, and what it replaced as current', async () => {
  const ctx = setupTest();

  const old = await ctx.seed.decision({ sessionID: 's2' });
  const replacer = await ctx.seed.decision({ replaces: [old.decisionID], sessionID: 's3' });

  await retractDecision(
    ctx,
    buildMockRetractInput({ decisionID: replacer.decisionID, version: replacer.version }),
  );

  const retracted = await readDecision(ctx, replacer.decisionID);
  const restored = await readDecision(ctx, old.decisionID);

  expect([
    retracted.kind === 'found' ? retracted.decision.state : null,
    restored.kind === 'found' ? restored.decision.state : null,
  ]).toStrictEqual(['retracted', 'current']);
});

test('it reads the decision as it was when the read began, when corrections land during the read', async () => {
  const ctx = setupTest();

  const recorded = await ctx.seed.decision();

  const real = ctx.store;
  let latestVersion = recorded.version;

  const correctOnce = async () => {
    await correctDecision(
      ctx,
      buildMockCorrectInput({
        decisionID: recorded.decisionID,
        version: latestVersion,
        changes: { title: `Title ${latestVersion + 1}` },
      }),
    );

    latestVersion += 1;
  };

  const racing: typeof real = {
    ...real,
    readDecision: async (decisionID) => {
      const versions = await real.readDecision(decisionID);

      await correctOnce();

      return versions;
    },
    readSnapshot: (work) =>
      real.readSnapshot((snapshot) =>
        work({
          ...snapshot,
          readDecision: async (decisionID) => {
            const versions = await snapshot.readDecision(decisionID);

            await correctOnce();

            return versions;
          },
        }),
      ),
  };

  const result = await readDecision({ ...ctx, store: racing }, recorded.decisionID);

  expect(result).toMatchObject({
    kind: 'found',
    decision: { state: 'current', versions: [{ version: 1, change: { kind: 'recorded' } }] },
  });
});
