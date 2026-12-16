import { expect, test } from 'bun:test';
import { buildFakeDecisionStore } from '@mindbutter/decisions/test-utils/build-fake-decision-store';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import { createPush } from './create-push.ts';
import { buildFakePushStore } from './test-utils/build-fake-push-store.ts';
import { buildMockCommitGuard } from './test-utils/build-mock-commit-guard.ts';
import { buildMockLoggedCheck } from './test-utils/build-mock-logged-check.ts';
import { buildStubTranscript } from './test-utils/build-stub-transcript.ts';

function setupTest() {
  const store = buildFakePushStore(buildFakeDecisionStore());
  const clock = createFakeClock({ startMs: 1_780_000_000_000 });

  const push = createPush({
    store,
    transcript: buildStubTranscript({}).transcript,
    workspace: buildStubWorkspace({}),
    clock,
    newCheckID: () => 'chk_1',
  });

  return { push, store, clock };
}

test('it settles the matches of a check as pushed once the hook reports it delivered', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(
    buildMockLoggedCheck({
      matches: [{ decisionID: 'dec_1', version: 1, phrase: 'release notes', outcome: 'prepared' }],
    }),
    buildMockCommitGuard(),
  );

  await ctx.push.delivered('chk_mock0001');

  const [check] = await ctx.store.readChecks({ limit: 1 });

  expect(check?.matches[0]?.outcome).toBe('pushed');
});

test('it starts the count of delivered decisions again at the time of the call', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(
    buildMockLoggedCheck({
      atMs: ctx.clock.now() - 1000,
      matches: [{ decisionID: 'dec_1', version: 1, phrase: 'release notes', outcome: 'prepared' }],
    }),
    buildMockCommitGuard(),
  );

  await ctx.push.delivered('chk_mock0001');
  await ctx.push.sessionStarted('6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40');

  const history = await ctx.store.readHistory(
    '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    ctx.clock.now(),
  );

  expect(history.delivered).toStrictEqual([]);
});

test('it lists the log through the store', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(buildMockLoggedCheck(), buildMockCommitGuard());

  const listed = await ctx.push.list({});

  expect(listed.checks.map((check) => check.checkID)).toStrictEqual(['chk_mock0001']);
});
