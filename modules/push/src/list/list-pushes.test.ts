import { expect, test } from 'bun:test';
import { buildFakeDecisionStore } from '@mindbutter/decisions/test-utils/build-fake-decision-store';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildFakePushStore } from '../test-utils/build-fake-push-store.ts';
import { buildMockCommitGuard } from '../test-utils/build-mock-commit-guard.ts';
import { buildMockLoggedCheck } from '../test-utils/build-mock-logged-check.ts';
import { buildMockLoggedMatch } from '../test-utils/build-mock-logged-match.ts';
import { buildMockTranscriptRead } from '../test-utils/build-mock-transcript-read.ts';
import { buildStubTranscript } from '../test-utils/build-stub-transcript.ts';
import type { TranscriptRead } from '../types.ts';
import { listPushes } from './list-pushes.ts';

function setupTest() {
  const reads: Record<string, TranscriptRead> = {};
  const owners: Record<string, string> = {};
  const inRange: Record<string, string> = {};
  const stub = buildStubTranscript(reads, owners, inRange);

  const deps = {
    store: buildFakePushStore(buildFakeDecisionStore()),
    transcript: stub.transcript,
    workspace: buildStubWorkspace({}),
    clock: createFakeClock({ startMs: 1_780_000_000_000 }),
    newCheckID: () => 'chk_1',
  };

  return {
    ...deps,
    reads,
    owners,
    inRange,
    calls: stub.calls,
    transcriptPath: buildMockLoggedCheck().transcriptPath,
  };
}

test('it adds to each match the excerpt of the text the check read', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['Now I add a changelog entry.'], {
    from: 5,
    to: 50,
  });

  await ctx.store.commitCheck(
    buildMockLoggedCheck({ from: 5, to: 50, matches: [buildMockLoggedMatch()] }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]?.matches).toStrictEqual([
    { ...buildMockLoggedMatch(), excerpt: 'Now I add a changelog entry.' },
  ]);

  expect(ctx.calls).toStrictEqual([{ path: ctx.transcriptPath, from: 5, to: 50 }]);
});

test('it reads the owner message after the range on a prompt check', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([], { to: 50 });
  ctx.owners[ctx.transcriptPath] = 'please write a changelog entry';

  await ctx.store.commitCheck(
    buildMockLoggedCheck({ moment: 'prompt', matches: [buildMockLoggedMatch()] }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]?.matches[0]?.excerpt).toBe('please write a changelog entry');
});

test('it reads the owner message in the range when the transcript took it before the hook ran', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([], { to: 50 });
  ctx.inRange[ctx.transcriptPath] = 'please write a changelog entry';

  await ctx.store.commitCheck(
    buildMockLoggedCheck({ moment: 'prompt', matches: [buildMockLoggedMatch()] }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]?.matches[0]?.excerpt).toBe('please write a changelog entry');
});

test('it gives a null excerpt when the transcript is gone', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(
    buildMockLoggedCheck({ matches: [buildMockLoggedMatch()] }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]?.matches[0]?.excerpt).toBeNull();
});

test('it reads no transcript for a check with no match', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(buildMockLoggedCheck(), buildMockCommitGuard());

  const listed = await listPushes(ctx, {});

  expect([listed.checks.length, ctx.calls]).toStrictEqual([1, []]);
});

test('it shows the time as ISO 8601 and the source range', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(
    buildMockLoggedCheck({ atMs: 1_780_000_000_000, from: 3, to: 9 }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]).toStrictEqual({
    checkID: 'chk_mock0001',
    at: '2026-05-28T20:26:40.000Z',
    sessionID: expect.any(String),
    cwd: '/home/ada/src/kite',
    moment: 'tool',
    source: { transcriptPath: ctx.transcriptPath, from: 3, to: 9 },
    matches: [],
  });
});

test('it lists 50 checks at most when the input gives no limit, and filters by the time given', async () => {
  const ctx = setupTest();

  for (let index = 0; index < 52; index += 1) {
    await ctx.store.commitCheck(
      buildMockLoggedCheck({ checkID: `chk_${index}`, atMs: index, from: index, to: index + 1 }),
      buildMockCommitGuard({ expectedCursor: index }),
    );
  }

  const all = await listPushes(ctx, {});
  const since = await listPushes(ctx, { since: new Date(50).toISOString() });

  expect([all.checks.length, since.checks.map((check) => check.checkID)]).toStrictEqual([
    50,
    ['chk_51', 'chk_50'],
  ]);
});
