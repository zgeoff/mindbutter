import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { startTestServer } from '@mindbutter/server/test-utils/start-test-server';
import { buildAssistantLine } from '@mindbutter/transcript-file/test-utils/build-assistant-line';
import { createTempDir } from '@zgeoff/testing/fs';
import { buildRecordJSON } from '../test-utils/build-record-json.ts';
import { runTestCLI } from '../test-utils/run-test-cli.ts';

async function setupTest() {
  const server = await startTestServer();

  const folder = createTempDir('mindbutter-test-tool-hook');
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
    stdin: (overrides: Record<string, unknown> = {}) =>
      JSON.stringify({
        session_id: 's1',
        cwd: '/tmp',
        transcript_path: transcriptPath,
        hook_event_name: 'PostToolUse',
        tool_name: 'Bash',
        tool_use_id: 'toolu_01',
        tool_response: { stdout: 'ok' },
        ...overrides,
      }),
    run: (stdin: string) =>
      runTestCLI({ argv: ['hook', 'post-tool-use'], port: server.port, stdin }),
  };
}

test('it prints the decision that the agent text since the last check matches', async () => {
  const ctx = await setupTest();

  await Bun.write(ctx.transcriptPath, buildAssistantLine('Now I add a changelog entry.'));

  const hook = await ctx.run(ctx.stdin());

  expect([hook.exitCode, hook.stdoutJSON]).toStrictEqual([
    0,
    {
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: expect.stringContaining('(matched "changelog entry")'),
      },
    },
  ]);
});

test('it runs the same check for a failed tool and names the failure event', async () => {
  const ctx = await setupTest();

  await Bun.write(ctx.transcriptPath, buildAssistantLine('Now I add a changelog entry.'));

  const hook = await ctx.run(
    ctx.stdin({
      hook_event_name: 'PostToolUseFailure',
      tool_response: undefined,
      error: 'Exit code 1',
    }),
  );

  expect(hook.stdoutJSON).toMatchObject({
    hookSpecificOutput: { hookEventName: 'PostToolUseFailure' },
  });
});

test('it pushes a decision once, and nothing at the next tool call', async () => {
  const ctx = await setupTest();

  await Bun.write(ctx.transcriptPath, buildAssistantLine('Now I add a changelog entry.'));

  const first = await ctx.run(ctx.stdin());

  await Bun.write(
    ctx.transcriptPath,
    buildAssistantLine('Now I add a changelog entry.') +
      buildAssistantLine('A second changelog entry.'),
  );

  const second = await ctx.run(ctx.stdin());

  expect([first.stdout === '{}\n', second.stdout]).toStrictEqual([false, '{}\n']);
});

test('it checks no call to a tool of mindbutter, and leaves the cursor where it was', async () => {
  const ctx = await setupTest();

  await Bun.write(ctx.transcriptPath, buildAssistantLine('Now I add a changelog entry.'));

  const own = await ctx.run(
    ctx.stdin({ tool_name: 'mcp__mindbutter__mindbutter_decisions_get', tool_response: {} }),
  );

  const later = await ctx.run(ctx.stdin());

  expect([own.stdout, later.stdout === '{}\n']).toStrictEqual(['{}\n', false]);
});

test('it checks no tool call that comes with no transcript path', async () => {
  const ctx = await setupTest();
  const hook = await ctx.run(ctx.stdin({ transcript_path: null }));

  expect([hook.exitCode, hook.stdout, hook.hookLog]).toStrictEqual([0, '{}\n', []]);
});
