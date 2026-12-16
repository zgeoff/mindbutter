import { expect, test } from 'bun:test';
import { buildFakeDecisionStore } from '@mindbutter/decisions/test-utils/build-fake-decision-store';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildFakePushStore } from '../test-utils/build-fake-push-store.ts';
import { buildFakeTranscript } from '../test-utils/build-fake-transcript.ts';
import { buildMockCommitGuard } from '../test-utils/build-mock-commit-guard.ts';
import { buildMockLoggedCheck } from '../test-utils/build-mock-logged-check.ts';
import { buildMockLoggedMatch } from '../test-utils/build-mock-logged-match.ts';
import { listPushes } from './list-pushes.ts';

function setupTest() {
  const transcript = buildFakeTranscript();

  const deps = {
    store: buildFakePushStore(buildFakeDecisionStore()),
    transcript: transcript.transcript,
    workspace: buildStubWorkspace({}),
    clock: createFakeClock({ startMs: 1_780_000_000_000 }),
    newCheckID: () => 'chk_1',
  };

  return { ...deps, files: transcript, path: '/home/ada/.claude/projects/kite/6c1e0b9a.jsonl' };
}

test('it adds to each match the excerpt of the text the check read', async () => {
  const ctx = setupTest();

  ctx.files.appendAgentText(ctx.path, 'Earlier, a changelog entry.');

  const read = ctx.files.appendAgentText(ctx.path, 'Now I add a changelog entry.');

  await ctx.store.commitCheck(
    buildMockLoggedCheck({
      source: { transcriptPath: ctx.path, ...read },
      matches: [buildMockLoggedMatch()],
    }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]?.matches).toStrictEqual([
    { ...buildMockLoggedMatch(), excerpt: 'Now I add a changelog entry.' },
  ]);
});

test('it reads the owner message at the offset the prompt check recorded, and keeps it after a later prompt', async () => {
  const ctx = setupTest();
  const read = ctx.files.appendAgentText(ctx.path, 'Shall I go on?');

  await ctx.store.commitCheck(
    buildMockLoggedCheck({
      moment: 'prompt',
      source: { transcriptPath: ctx.path, ...read },
      promptAt: read.to,
      matches: [buildMockLoggedMatch({ phrase: 'blue door' })],
    }),
    buildMockCommitGuard(),
  );

  ctx.files.appendOwnerMessage(ctx.path, 'paint the blue door');

  const before = await listPushes(ctx, {});

  ctx.files.appendAgentText(ctx.path, 'Done.');
  ctx.files.appendOwnerMessage(ctx.path, 'lock the blue door');

  const after = await listPushes(ctx, {});

  expect([before, after].map((listed) => listed.checks[0]?.matches[0]?.excerpt)).toStrictEqual([
    'paint the blue door',
    'paint the blue door',
  ]);
});

test('it never takes an earlier owner message in the range as the prompt the check read', async () => {
  const ctx = setupTest();
  const earlier = ctx.files.appendOwnerMessage(ctx.path, 'paint the blue door');
  const reply = ctx.files.appendAgentText(ctx.path, 'Painted.');

  await ctx.store.commitCheck(
    buildMockLoggedCheck({
      moment: 'prompt',
      source: { transcriptPath: ctx.path, from: earlier.from, to: reply.to },
      promptAt: reply.to,
      matches: [buildMockLoggedMatch({ phrase: 'blue door' })],
    }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]?.matches[0]?.excerpt).toBeNull();
});

test('it gives a null excerpt when the transcript is gone, or the check had none', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(
    buildMockLoggedCheck({ checkID: 'chk_gone', matches: [buildMockLoggedMatch()] }),
    buildMockCommitGuard(),
  );

  await ctx.store.commitCheck(
    buildMockLoggedCheck({
      checkID: 'chk_none',
      moment: 'prompt',
      source: null,
      matches: [buildMockLoggedMatch()],
    }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks.map((check) => [check.source, check.matches[0]?.excerpt])).toStrictEqual([
    [null, null],
    [{ transcriptPath: ctx.path, from: 0, to: 120 }, null],
  ]);
});

test('it shows the time as ISO 8601 and the source range', async () => {
  const ctx = setupTest();

  await ctx.store.commitCheck(
    buildMockLoggedCheck({
      atMs: 1_780_000_000_000,
      source: { transcriptPath: ctx.path, from: 3, to: 9 },
    }),
    buildMockCommitGuard(),
  );

  const listed = await listPushes(ctx, {});

  expect(listed.checks[0]).toStrictEqual({
    checkID: 'chk_mock0001',
    at: '2026-05-28T20:26:40.000Z',
    sessionID: expect.any(String),
    cwd: '/home/ada/src/kite',
    moment: 'tool',
    source: { transcriptPath: ctx.path, from: 3, to: 9 },
    matches: [],
  });
});

test('it lists 50 checks at most when the input gives no limit, and filters by the time given', async () => {
  const ctx = setupTest();

  for (let index = 0; index < 52; index += 1) {
    await ctx.store.commitCheck(
      buildMockLoggedCheck({
        checkID: `chk_${index}`,
        atMs: index,
        source: { transcriptPath: ctx.path, from: index, to: index + 1 },
      }),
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
