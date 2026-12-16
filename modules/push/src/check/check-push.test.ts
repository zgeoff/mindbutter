import { expect, test } from 'bun:test';
import { createDecisions } from '@mindbutter/decisions';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildFakeDecisionStore } from '@mindbutter/decisions/test-utils/build-fake-decision-store';
import { buildMockCorrectInput } from '@mindbutter/decisions/test-utils/build-mock-correct-input';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import { buildFakePushStore } from '../test-utils/build-fake-push-store.ts';
import { buildMockCommitGuard } from '../test-utils/build-mock-commit-guard.ts';
import { buildMockLoggedCheck } from '../test-utils/build-mock-logged-check.ts';
import { buildMockLoggedMatch } from '../test-utils/build-mock-logged-match.ts';
import { buildMockTranscriptRead } from '../test-utils/build-mock-transcript-read.ts';
import { buildStubTranscript } from '../test-utils/build-stub-transcript.ts';
import type { CheckInput, TranscriptRead } from '../types.ts';
import { checkPush } from './check-push.ts';

function setupTest() {
  const decisionStore = buildFakeDecisionStore();
  const clock = createFakeClock({ startMs: 1_780_000_000_000 });
  const reads: Record<string, TranscriptRead> = {};
  const stub = buildStubTranscript(reads);
  const pushStore = buildFakePushStore(decisionStore);

  const decisionDeps = {
    store: decisionStore,
    workspace: buildStubWorkspace({
      '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'retry-queue' },
    }),
    clock,
    newDecisionID: buildCountingIDSource(),
  };

  const ids = buildCountingIDSource();

  const deps = {
    store: pushStore,
    transcript: stub.transcript,
    workspace: decisionDeps.workspace,
    clock,
    newCheckID: () => ids().replace('dec_', 'chk_'),
  };

  const transcriptPath = '/home/ada/.claude/projects/kite/s1.jsonl';

  const input: CheckInput = {
    sessionID: 's1',
    cwd: '/home/ada/src/kite',
    transcriptPath,
    moment: 'tool',
    prompt: null,
  };

  return {
    ...deps,
    reads,
    calls: stub.calls,
    input,
    transcriptPath,
    decisions: createDecisions(decisionDeps),
    seed: buildDecisionSeeder(decisionDeps),
  };
}

test('it pushes a decision whose phrase the agent wrote since the cursor', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(["I'll add a changelog entry."]);

  await ctx.seed.decision({ triggers: ['changelog entry'] });

  const result = await checkPush(ctx, ctx.input);

  expect(result).toStrictEqual({
    checkID: 'chk_1',
    context: expect.stringContaining(
      '- dec_1 Release notes name each change a user can see (matched "changelog entry")',
    ),
    pushed: ['dec_1'],
  });
});

test('it pushes the three other matches and none over the cap when the session wrote one of four', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['Next, the changelog entry.']);

  await ctx.seed.decision({
    title: 'Entries name the user',
    triggers: ['changelog entry'],
    sessionID: 's1',
  });

  await ctx.seed.decision({ title: 'Entries are one line', triggers: ['changelog entry'] });
  await ctx.seed.decision({ title: 'Entries link the PR', triggers: ['changelog entry'] });
  await ctx.seed.decision({ title: 'Entries skip chores', triggers: ['changelog entry'] });

  const result = await checkPush(ctx, ctx.input);
  const [logged] = await ctx.store.readChecks({ limit: 1 });

  expect([
    result.pushed.toSorted(),
    logged?.matches.map((match) => match.outcome).toSorted(),
  ]).toStrictEqual([
    ['dec_2', 'dec_3', 'dec_4'],
    ['already-pushed', 'prepared', 'prepared', 'prepared'],
  ]);
});

test('it pushes nothing when no phrase matched, and still logs the check and moves the cursor', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['Reading the files.'], { to: 80 });

  await ctx.seed.decision({ triggers: ['changelog entry'] });

  const result = await checkPush(ctx, ctx.input);
  const logged = await ctx.store.readChecks({ limit: 10 });
  const cursor = await ctx.store.readCursor('s1', ctx.transcriptPath);

  expect([result, cursor, logged[0]?.matches]).toStrictEqual([
    { checkID: 'chk_1', context: null, pushed: [] },
    80,
    [],
  ]);
});

test('it reads from the session cursor', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['a'], { to: 80 });

  await checkPush(ctx, ctx.input);
  await checkPush(ctx, ctx.input);

  expect(ctx.calls.map((call) => call.from)).toStrictEqual([0, 80]);
});

test('it checks the owner message on the prompt moment only', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([]);

  await ctx.seed.decision({ triggers: ['changelog entry'] });

  const onTool = await checkPush(ctx, { ...ctx.input, prompt: 'write a changelog entry' });

  const onPrompt = await checkPush(ctx, {
    ...ctx.input,
    moment: 'prompt',
    prompt: 'write a changelog entry',
  });

  expect([onTool.pushed, onPrompt.pushed]).toStrictEqual([[], ['dec_1']]);
});

test('it checks the agent text with the owner message on the prompt moment', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['Shall I write the release notes?']);

  await ctx.seed.decision({ triggers: ['release notes'] });

  const result = await checkPush(ctx, { ...ctx.input, moment: 'prompt', prompt: 'yes please' });

  expect(result.pushed).toStrictEqual(['dec_1']);
});

test('it checks only the owner message when the transcript is missing', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ triggers: ['changelog entry'] });

  const result = await checkPush(ctx, {
    ...ctx.input,
    moment: 'prompt',
    prompt: 'a changelog entry',
  });

  expect(result.pushed).toStrictEqual(['dec_1']);
});

test('it logs prepared and does not push the same decision again once delivered', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision();

  const first = await checkPush(ctx, ctx.input);

  await ctx.store.markDelivered(first.checkID);

  ctx.clock.advance(1000);

  const second = await checkPush(ctx, ctx.input);
  const logged = await ctx.store.readChecks({ limit: 10 });

  expect([
    first.pushed,
    second.pushed,
    logged.map((check) => check.matches[0]?.outcome),
  ]).toStrictEqual([['dec_1'], [], ['already-pushed', 'pushed']]);
});

test('it pushes a match again when its first push was never delivered, and settles once delivered', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision();

  await checkPush(ctx, ctx.input);

  ctx.clock.advance(60_000);

  const second = await checkPush(ctx, ctx.input);

  await ctx.store.markDelivered(second.checkID);

  ctx.clock.advance(60_000);

  const third = await checkPush(ctx, ctx.input);
  const logged = await ctx.store.readChecks({ limit: 10 });

  expect([
    second.pushed,
    third.pushed,
    logged.map((check) => check.matches[0]?.outcome),
  ]).toStrictEqual([['dec_1'], [], ['already-pushed', 'pushed', 'prepared']]);
});

test('it pushes a prepared match again with no new text, within 10 minutes', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision();

  await checkPush(ctx, ctx.input);

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([], { from: 10, to: 10 });

  ctx.clock.advance(9 * 60_000);

  const second = await checkPush(ctx, ctx.input);

  expect(second.pushed).toStrictEqual(['dec_1']);
});

test('it does not push a prepared match again after 10 minutes', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision();

  const first = await checkPush(ctx, ctx.input);

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([], { from: 10, to: 10 });

  ctx.clock.advance(11 * 60_000);

  const second = await checkPush(ctx, ctx.input);

  expect([first.pushed, second.pushed]).toStrictEqual([['dec_1'], []]);
});

test('it pushes a delivered decision again after the session starts again', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision();

  const first = await checkPush(ctx, ctx.input);

  await ctx.store.markDelivered(first.checkID);

  ctx.clock.advance(1000);

  await ctx.store.markSessionStart('s1', ctx.clock.now());

  ctx.clock.advance(1000);

  const second = await checkPush(ctx, ctx.input);

  expect(second.pushed).toStrictEqual(['dec_1']);
});

test('it pushes a corrected version after the old one was delivered', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  const written = await ctx.seed.decision();
  const first = await checkPush(ctx, ctx.input);

  await ctx.store.markDelivered(first.checkID);

  ctx.clock.advance(1000);

  await ctx.decisions.correct(
    buildMockCorrectInput({
      decisionID: written.decisionID,
      version: 1,
      changes: { why: 'Users skim them.' },
    }),
  );

  const second = await checkPush(ctx, ctx.input);

  expect([first.pushed, second.pushed, second.context]).toStrictEqual([
    ['dec_1'],
    ['dec_1'],
    expect.stringContaining('Why: Users skim them.'),
  ]);
});

test('it reads again from the new cursor when the cursor moved under the check', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision();

  let moved = false;

  const store = {
    ...ctx.store,
    commitCheck: (...args: Parameters<typeof ctx.store.commitCheck>) => {
      if (moved) {
        return ctx.store.commitCheck(...args);
      }

      moved = true;

      return Promise.resolve({ kind: 'cursor-moved' } as const);
    },
  };

  const result = await checkPush({ ...ctx, store }, ctx.input);

  expect([result.pushed, ctx.calls.length]).toStrictEqual([['dec_1'], 2]);
});

test('it pushes nothing after three attempts whose cursor moved each time', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision();

  const store = {
    ...ctx.store,
    commitCheck: () => Promise.resolve({ kind: 'cursor-moved' } as const),
  };

  const result = await checkPush({ ...ctx, store }, ctx.input);

  expect([result, ctx.calls.length]).toStrictEqual([
    { checkID: 'chk_1', context: null, pushed: [] },
    3,
  ]);
});

test('it checks a decision at the place of the caller only', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision({ holds: 'session', sessionID: 'another-session' });

  const result = await checkPush(ctx, ctx.input);

  expect(result.pushed).toStrictEqual([]);
});

test('it leaves the matches that a rival check prepared when its own cursor moved', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision({ triggers: ['release notes'] });

  let moved = false;

  const store = {
    ...ctx.store,
    commitCheck: async (...args: Parameters<typeof ctx.store.commitCheck>) => {
      if (moved) {
        return ctx.store.commitCheck(...args);
      }

      moved = true;

      await ctx.store.commitCheck(
        buildMockLoggedCheck({
          checkID: 'chk_rival',
          atMs: ctx.clock.now(),
          sessionID: ctx.input.sessionID,
          source: { transcriptPath: ctx.transcriptPath, from: 0, to: 10 },
          matches: [buildMockLoggedMatch({ outcome: 'prepared', phrase: 'release notes' })],
        }),
        buildMockCommitGuard(),
      );

      ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([], { from: 10, to: 20 });

      return { kind: 'cursor-moved' } as const;
    },
  };

  const result = await checkPush({ ...ctx, store }, ctx.input);

  expect(result.pushed).toStrictEqual([]);
});

test('it pushes a prepared match again at a next check more than a second later', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision({ triggers: ['release notes'] });

  await checkPush(ctx, ctx.input);

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([], { from: 10, to: 20 });

  ctx.clock.advance(1001);

  const second = await checkPush(ctx, ctx.input);

  expect(second.pushed).toStrictEqual(['dec_1']);
});

test('it does not push again, with no new text, a match another check prepared within the last second', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  await ctx.seed.decision({ triggers: ['release notes'] });

  const first = await checkPush(ctx, ctx.input);

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead([], { from: 10, to: 10 });

  ctx.clock.advance(900);

  const second = await checkPush(ctx, ctx.input);

  expect([first.pushed, second.pushed]).toStrictEqual([['dec_1'], []]);
});

test('it does not push a match that a check of a subagent transcript of the session prepared within the last second', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['the release notes'], { to: 10 });

  ctx.reads['/home/ada/.claude/projects/kite/s1/agent-1.jsonl'] = buildMockTranscriptRead(
    ['the release notes'],
    { to: 10 },
  );

  await ctx.seed.decision({ triggers: ['release notes'] });

  const main = await checkPush(ctx, ctx.input);

  const subagent = await checkPush(ctx, {
    ...ctx.input,
    transcriptPath: '/home/ada/.claude/projects/kite/s1/agent-1.jsonl',
  });

  const logged = await ctx.store.readChecks({ limit: 10 });

  expect([main.pushed, subagent, logged.map((check) => check.matches[0]?.outcome)]).toStrictEqual([
    ['dec_1'],
    { checkID: 'chk_2', context: null, pushed: [] },
    ['already-pushed', 'prepared'],
  ]);
});

test('it checks the owner message alone, with no cursor, when the hook gave no transcript', async () => {
  const ctx = setupTest();

  await ctx.seed.decision({ triggers: ['changelog entry'] });

  const result = await checkPush(ctx, {
    ...ctx.input,
    transcriptPath: null,
    moment: 'prompt',
    prompt: 'add a changelog entry',
  });

  const logged = await ctx.store.readChecks({ limit: 1 });

  expect([
    result.pushed,
    logged.map((check) => [check.source, check.promptAt]),
    ctx.calls,
  ]).toStrictEqual([['dec_1'], [[null, null]], []]);
});

test('it records the transcript size on a prompt check, where the owner message goes in', async () => {
  const ctx = setupTest();

  ctx.reads[ctx.transcriptPath] = buildMockTranscriptRead(['Shall I go on?'], {
    to: 120,
    size: 140,
  });

  await checkPush(ctx, { ...ctx.input, moment: 'prompt', prompt: 'yes, go on' });

  const logged = await ctx.store.readChecks({ limit: 1 });

  expect(logged.map((check) => check.promptAt)).toStrictEqual([140]);
});
