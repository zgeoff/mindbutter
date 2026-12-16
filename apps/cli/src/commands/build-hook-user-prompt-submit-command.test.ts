import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { startTestServer } from '@mindbutter/server/test-utils/start-test-server';
import { buildAssistantLine } from '@mindbutter/transcript-file/test-utils/build-assistant-line';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts } from '@zgeoff/testing/process';
import type { startTimer } from '../start-timer.ts';
import { buildRecordJSON } from '../test-utils/build-record-json.ts';
import { runTestCLI } from '../test-utils/run-test-cli.ts';

async function setupTest() {
  const server = await startTestServer();

  const folder = createTempDir('mindbutter-test-prompt-hook');
  const transcriptPath = join(folder.path, 'session.jsonl');

  await runTestCLI({
    argv: [
      'decisions',
      'record',
      '--input',
      buildRecordJSON({ holds: 'everywhere', triggers: ['changelog entry'] }),
    ],
    port: server.port,
    env: { CLAUDE_CODE_SESSION_ID: 'writer' },
  });

  return {
    ...server,
    transcriptPath,
    stdin: (prompt: string) =>
      JSON.stringify({
        session_id: 's1',
        cwd: '/tmp',
        transcript_path: transcriptPath,
        hook_event_name: 'UserPromptSubmit',
        prompt,
      }),
    run: (stdin: string, extra: { port?: number; startTimer?: typeof startTimer } = {}) =>
      runTestCLI({
        argv: ['hook', 'user-prompt-submit'],
        port: extra.port ?? server.port,
        stdin,
        ...(extra.startTimer === undefined ? {} : { startTimer: extra.startTimer }),
      }),
    list: () => runTestCLI({ argv: ['pushes', 'list', '--session-i-d', 's1'], port: server.port }),
  };
}

test('it prints the decision that the owner message matches as additionalContext JSON', async () => {
  const ctx = await setupTest();
  const hook = await ctx.run(ctx.stdin('please add a changelog entry'));

  expect([hook.exitCode, hook.stdoutJSON, hook.hookLog]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: expect.stringContaining('(matched "changelog entry")'),
      },
    },
    [],
  ]);
});

test('it logs the push as pushed once it has printed it', async () => {
  const ctx = await setupTest();

  await ctx.run(ctx.stdin('please add a changelog entry'));

  const listed = await ctx.list();

  expect(listed.stdoutJSON).toMatchObject({
    checks: [{ moment: 'prompt', matches: [{ phrase: 'changelog entry', outcome: 'pushed' }] }],
  });
});

test('it checks the agent text that the owner is answering', async () => {
  const ctx = await setupTest();

  await Bun.write(ctx.transcriptPath, buildAssistantLine('Shall I write the changelog entry now?'));

  const hook = await ctx.run(ctx.stdin('yes'));

  expect(hook.stdoutJSON).toMatchObject({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit' },
  });
});

test('it prints {} when nothing matched', async () => {
  const ctx = await setupTest();
  const hook = await ctx.run(ctx.stdin('rename the file'));

  expect([hook.exitCode, hook.stdout]).toStrictEqual([0, '{}\n']);
});

test('it prints {}, logs one line and exits 0 when the daemon is down', async () => {
  const ctx = await setupTest();

  const hook = await ctx.run(ctx.stdin('add a changelog entry'), {
    port: claimFreePorts(1).take(),
  });

  expect([hook.exitCode, hook.stdout, hook.hookLog]).toStrictEqual([
    0,
    '{}\n',
    [expect.stringContaining('user-prompt-submit: The mindbutter daemon is not running')],
  ]);
});

test('it pushes nothing, logs one line and exits 0 when the daemon does not answer in time', async () => {
  const ctx = await setupTest();

  const hook = await ctx.run(ctx.stdin('add a changelog entry'), {
    startTimer: () => ({ elapsed: Promise.resolve(), cancel: () => {} }),
  });

  expect([hook.exitCode, hook.stdout, hook.hookLog]).toStrictEqual([
    0,
    '{}\n',
    [expect.stringContaining('user-prompt-submit: it did not answer within 1 second')],
  ]);
});

test('it checks the owner message alone when the hook gives no transcript path', async () => {
  const ctx = await setupTest();

  const hook = await ctx.run(
    JSON.stringify({
      session_id: 's1',
      cwd: '/tmp',
      transcript_path: null,
      prompt: 'add a changelog entry',
    }),
  );

  expect([hook.exitCode, hook.stdoutJSON, hook.hookLog]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: expect.stringContaining('(matched "changelog entry")'),
      },
    },
    [],
  ]);
});

test.each([[''], ['not json'], ['{"session_id":"s1"}']])(
  'it prints {}, logs one line and exits 0 for the input %p',
  async (stdin) => {
    const ctx = await setupTest();
    const hook = await ctx.run(stdin);

    expect([hook.exitCode, hook.stdout, hook.hookLog.length]).toStrictEqual([0, '{}\n', 1]);
  },
);

test('it never reports a push as delivered when it gave up before the daemon answered', async () => {
  const ctx = await setupTest();

  await runTestCLI({
    argv: ['hook', 'user-prompt-submit'],
    port: ctx.port,
    stdin: ctx.stdin('add a changelog entry'),
    startTimer: () => ({ elapsed: Promise.resolve(), cancel: () => {} }),
    appendHookLog: () =>
      waitFor(async () => {
        const listed = await ctx.list();

        expect(listed.stdoutJSON).toMatchObject({ checks: [{ moment: 'prompt' }] });
      }),
  });

  const listed = await ctx.list();

  expect(listed.stdoutJSON).toMatchObject({ checks: [{ matches: [{ outcome: 'prepared' }] }] });
});

test('it answers when the hook log never takes the line', async () => {
  const ctx = await setupTest();

  const hook = await runTestCLI({
    argv: ['hook', 'user-prompt-submit'],
    port: ctx.port,
    stdin: ctx.stdin('add a changelog entry'),
    startTimer: () => ({ elapsed: Promise.resolve(), cancel: () => {} }),
    appendHookLog: () => new Promise<void>(() => {}),
  });

  expect([hook.exitCode, hook.stdout]).toStrictEqual([0, '{}\n']);
});
