import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { startTestServer } from '@mindbutter/server/test-utils/start-test-server';
import { buildAssistantLine } from '@mindbutter/transcript-file/test-utils/build-assistant-line';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts } from '@zgeoff/testing/process';
import { buildRecordJSON } from '../test-utils/build-record-json.ts';
import { buildSessionStartStdin } from '../test-utils/build-session-start-stdin.ts';
import { runTestCLI } from '../test-utils/run-test-cli.ts';

async function setupTest() {
  const server = await startTestServer();

  return {
    ...server,
    record: () =>
      runTestCLI({
        argv: ['decisions', 'record', '--input', buildRecordJSON()],
        port: server.port,
        env: { CLAUDE_CODE_SESSION_ID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40' },
      }),
    runHook: (stdin: string) =>
      runTestCLI({ argv: ['hook', 'session-start'], port: server.port, stdin }),
  };
}

test('it prints the index from the daemon as additionalContext JSON and exits 0', async () => {
  const ctx = await setupTest();

  await ctx.record();

  const hook = await ctx.runHook(buildSessionStartStdin());

  expect([hook.exitCode, hook.stdoutJSON]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: expect.stringContaining('Release notes name each change a user can see'),
      },
    },
  ]);
});

test('it builds the index from the database file when the daemon is down', async () => {
  const ctx = await setupTest();

  await ctx.record();
  await ctx.server.stop();

  const hook = await runTestCLI({
    argv: ['hook', 'session-start'],
    port: ctx.port,
    env: { MINDBUTTER_DB: ctx.dbPath },
    stdin: buildSessionStartStdin(),
  });

  expect([hook.exitCode, hook.stdoutJSON]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: expect.stringContaining('Release notes name each change a user can see'),
      },
    },
  ]);
});

test('it prints an empty index and creates no file when the daemon is down and the database is missing', async () => {
  const folder = createTempDir('mindbutter-test-hook');
  const dbPath = join(folder.path, 'mindbutter.db');

  const hook = await runTestCLI({
    argv: ['hook', 'session-start'],
    port: claimFreePorts(1).take(),
    env: { MINDBUTTER_DB: dbPath },
    stdin: buildSessionStartStdin(),
  });

  expect([hook.exitCode, hook.stdoutJSON, existsSync(dbPath)]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: expect.stringContaining('Everywhere\n(none)'),
      },
    },
    false,
  ]);
});

test('it exits 0 with one line that says why, when the hook input is unreadable', async () => {
  const ctx = await setupTest();
  const hook = await ctx.runHook('not json');

  expect([hook.exitCode, hook.stdoutJSON]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext:
          'mindbutter is unavailable: The hook input is not the JSON of a SessionStart hook: it needs session_id and cwd.',
      },
    },
  ]);
});

test('it exits 0 with an unavailable line when the database file cannot be read', async () => {
  const folder = createTempDir('mindbutter-test-hook');
  const dbPath = join(folder.path, 'mindbutter.db');

  await Bun.write(dbPath, 'this is not a database');

  const hook = await runTestCLI({
    argv: ['hook', 'session-start'],
    port: claimFreePorts(1).take(),
    env: { MINDBUTTER_DB: dbPath },
    stdin: buildSessionStartStdin(),
  });

  expect([hook.exitCode, hook.stdoutJSON]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: expect.stringMatching(/^mindbutter is unavailable: the daemon is down/u),
      },
    },
  ]);
});

test('it gives up at its time limit when nothing answers, and still exits 0', async () => {
  const hook = await runTestCLI({
    argv: ['hook', 'session-start'],
    port: claimFreePorts(1).take(),
    stdin: buildSessionStartStdin(),
    readLocalIndex: () => new Promise<string>(() => {}),
    startTimer: (delayMs) => ({
      elapsed: delayMs === 450 ? Promise.resolve() : new Promise<void>(() => {}),
      cancel: () => {},
    }),
  });

  expect([hook.exitCode, hook.stdoutJSON, hook.hookLog[0]]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: 'mindbutter is unavailable: it did not answer within 500 ms.',
      },
    },
    'session-start: it did not answer within 500 ms.',
  ]);
});

test('it builds the index from the database file and exits 0 when MINDBUTTER_PORT is invalid', async () => {
  const ctx = await setupTest();

  await ctx.record();
  await ctx.server.stop();

  const hook = await runTestCLI({
    argv: ['hook', 'session-start'],
    port: ctx.port,
    env: { MINDBUTTER_PORT: 'invalid', MINDBUTTER_DB: ctx.dbPath },
    stdin: buildSessionStartStdin(),
  });

  expect([hook.exitCode, hook.stdoutJSON]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: expect.stringContaining('Release notes name each change a user can see'),
      },
    },
  ]);
});

test('it prints one line that does not blame the database when git fails', async () => {
  const hook = await runTestCLI({
    argv: ['hook', 'session-start'],
    port: claimFreePorts(1).take(),
    stdin: buildSessionStartStdin(),
    readLocalIndex: () =>
      Promise.reject(new Error('git config failed\nfatal: unable to parse command-line config\n')),
  });

  expect(hook.stdoutJSON).toStrictEqual({
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext:
        'mindbutter is unavailable: the daemon is down and the index did not build: git config failed fatal: unable to parse command-line config',
    },
  });
});

test('it starts the count of delivered pushes again once it has printed the index', async () => {
  const server = await startTestServer();

  const folder = createTempDir('mindbutter-test-start-hook');
  const transcriptPath = join(folder.path, 'session.jsonl');

  await Bun.write(transcriptPath, buildAssistantLine('Now I add a changelog entry.'));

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

  const check = (event: string) =>
    runTestCLI({
      argv: ['hook', 'user-prompt-submit'],
      port: server.port,
      stdin: JSON.stringify({
        session_id: 's1',
        cwd: '/tmp',
        transcript_path: transcriptPath,
        hook_event_name: event,
        prompt: 'add a changelog entry',
      }),
    });

  const first = await check('UserPromptSubmit');
  const same = await check('UserPromptSubmit');

  await runTestCLI({
    argv: ['hook', 'session-start'],
    port: server.port,
    stdin: buildSessionStartStdin({ session_id: 's1' }),
  });

  const afterStart = await check('UserPromptSubmit');

  expect([first.stdout === '{}\n', same.stdout, afterStart.stdout === '{}\n']).toStrictEqual([
    false,
    '{}\n',
    false,
  ]);
});

test('it logs one line and still prints the index when the daemon is down for the session start call', async () => {
  const ctx = await setupTest();

  await ctx.record();
  await ctx.server.stop();

  const hook = await runTestCLI({
    argv: ['hook', 'session-start'],
    port: ctx.port,
    env: { MINDBUTTER_DB: ctx.dbPath },
    stdin: buildSessionStartStdin(),
  });

  expect([hook.exitCode, hook.hookLog]).toStrictEqual([
    0,
    [expect.stringContaining('session-start: The mindbutter daemon is not running')],
  ]);
});
