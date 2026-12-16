import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import { createDecisions } from './create-decisions.ts';
import { buildCountingIDSource } from './test-utils/build-counting-id-source.ts';
import { buildDecisionSeeder } from './test-utils/build-decision-seeder.ts';
import { buildFakeDecisionStore } from './test-utils/build-fake-decision-store.ts';
import { buildMockRecordInput } from './test-utils/build-mock-record-input.ts';
import { buildStubWorkspace } from './test-utils/build-stub-workspace.ts';
import type { WorkspaceRead } from './types.ts';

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

test('it records, corrects, retracts and restores a decision through one module', async () => {
  const ctx = setupTest();
  const decisions = createDecisions(ctx);
  const writer = { cwd: '/home/ada/src/kite', sessionID: 's1', agent: 'claude-code' };

  const recorded = await decisions.record(buildMockRecordInput());

  const corrected = await decisions.correct({
    ...writer,
    decisionID: 'dec_1',
    version: 1,
    changes: { holds: 'everywhere' },
    reason: 'The owner said it holds everywhere.',
  });

  const retracted = await decisions.retract({
    ...writer,
    decisionID: 'dec_1',
    version: 2,
    reason: 'An agent chose this.',
  });

  const restored = await decisions.correct({
    ...writer,
    decisionID: 'dec_1',
    version: 3,
    changes: {},
    reason: 'The owner did choose it.',
    restore: true,
  });

  const read = await decisions.read('dec_1');

  expect([recorded.kind, corrected.kind, retracted.kind, restored.kind]).toStrictEqual([
    'recorded',
    'corrected',
    'retracted',
    'corrected',
  ]);

  expect(read).toMatchObject({
    kind: 'found',
    decision: { state: 'current', versions: [{}, {}, {}, { version: 4 }] },
  });
});

test('it attaches a source through the module', async () => {
  const ctx = setupTest();
  const decisions = createDecisions(ctx);

  await decisions.record(buildMockRecordInput());

  const result = await decisions.attachSource({
    decisionID: 'dec_1',
    version: 1,
    transcript: { path: '/tmp/session.jsonl', toolUseID: 'toolu_1' },
  });

  expect(result).toStrictEqual({ kind: 'attached' });
});
