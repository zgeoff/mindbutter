import { expect, test } from 'bun:test';
import { buildMockRecordInput } from '@mindbutter/server/test-utils/build-mock-record-input';
import { callMcp } from '@mindbutter/server/test-utils/call-mcp';
import { startTestServer } from '@mindbutter/server/test-utils/start-test-server';
import { z } from 'zod';
import { buildRecordJSON } from './test-utils/build-record-json.ts';
import { parseWritten } from './test-utils/parse-written.ts';
import { runTestCLI } from './test-utils/run-test-cli.ts';

async function setupTest() {
  const server = await startTestServer();

  return {
    ...server,
    session: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    record: buildRecordJSON(),
    run: (argv: string[], stdin?: string) =>
      runTestCLI({
        argv,
        port: server.port,
        env: { CLAUDE_CODE_SESSION_ID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40' },
        ...(stdin === undefined ? {} : { stdin }),
      }),
  };
}

test('it records a decision with the folder and the session filled in', async () => {
  const ctx = await setupTest();
  const recorded = await ctx.run(['decisions', 'record', '--input', ctx.record]);

  expect([recorded.exitCode, recorded.stdoutJSON]).toStrictEqual([
    0,
    { kind: 'recorded', decisionID: expect.stringMatching(/^dec_/u), version: 1 },
  ]);
});

test('it stores no triggers for a record that leaves them out', async () => {
  const ctx = await setupTest();

  const recorded = await ctx.run([
    'decisions',
    'record',
    '--input',
    buildRecordJSON({ triggers: undefined }),
  ]);

  const written = parseWritten(recorded.stdout);

  const read = await ctx.run(['decisions', 'get', written.decisionID]);

  expect(read.stdoutJSON).toMatchObject({ versions: [{ triggers: [] }] });
});

test('it keeps the session that the input gives over the environment', async () => {
  const ctx = await setupTest();

  const recorded = await ctx.run([
    'decisions',
    'record',
    '--input',
    buildRecordJSON({ sessionID: 'other-session' }),
  ]);

  const written = parseWritten(recorded.stdout);

  const read = await ctx.run(['decisions', 'get', written.decisionID]);

  expect(read.stdoutJSON).toMatchObject({ where: { sessionID: 'other-session' } });
});

test('it lists decisions of every session, because list takes no place from the environment', async () => {
  const ctx = await setupTest();

  await ctx.run([
    'decisions',
    'record',
    '--input',
    buildRecordJSON({ sessionID: 'other-session' }),
  ]);

  const listed = await ctx.run(['decisions', 'list']);

  expect(listed.stdoutJSON).toMatchObject({ decisions: [{ decisionID: expect.any(String) }] });
});

test('it fills the folder and the session into the index command, which takes no flag', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['decisions', 'index']);

  expect(result.stdoutJSON).toMatchObject({
    text: expect.stringContaining(`This session's ID is ${ctx.session}.`),
  });
});

test('it prints readable text with --human', async () => {
  const ctx = await setupTest();
  const recorded = await ctx.run(['decisions', 'record', '--input', ctx.record, '--human']);

  expect(recorded.stdout).toMatch(/^Recorded dec_\w+, version 1\.\n$/u);
});

test('it exits 1 with the typed error of a refusal', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['decisions', 'get', 'dec_missing']);

  expect([result.exitCode, result.stderrJSON]).toStrictEqual([
    1,
    {
      error: {
        kind: 'refused',
        code: 'NOT_FOUND',
        message: expect.any(String),
        data: { decisionID: 'dec_missing' },
      },
    },
  ]);
});

test('it tells the caller to start mindbutter serve when the daemon is down', async () => {
  const ctx = await setupTest();

  await ctx.server.stop();

  const result = await ctx.run(['decisions', 'list']);

  expect([result.exitCode, result.stderr]).toStrictEqual([
    3,
    expect.stringContaining('Start it with `mindbutter serve`'),
  ]);
});

test('it attaches the transcript place of an MCP write through the post-tool-use hook', async () => {
  const ctx = await setupTest();

  // The response is the daemon's own MCP answer, not one the test invents.
  const response = await callMcp({
    url: ctx.url,
    method: 'tools/call',
    params: {
      name: 'mindbutter_decisions_record',
      arguments: buildMockRecordInput({ sessionID: ctx.session }),
    },
  });

  const hook = await ctx.run(
    ['hook', 'post-tool-use'],
    JSON.stringify({
      tool_name: 'mcp__mindbutter__mindbutter_decisions_record',
      tool_use_id: 'toolu_01',
      transcript_path: '/home/ada/.claude/projects/kite/s1.jsonl',
      tool_response: response,
    }),
  );

  const decisionID = z
    .object({ structuredContent: z.object({ decisionID: z.string() }) })
    .parse(response).structuredContent.decisionID;

  const read = await ctx.run(['decisions', 'get', decisionID]);

  expect([hook.exitCode, hook.stdout]).toStrictEqual([0, '{}\n']);

  expect(read.stdoutJSON).toMatchObject({
    versions: [
      { transcript: { path: '/home/ada/.claude/projects/kite/s1.jsonl', toolUseID: 'toolu_01' } },
    ],
  });
});

test('it ignores a hook call for another tool', async () => {
  const ctx = await setupTest();

  const hook = await ctx.run(
    ['hook', 'post-tool-use'],
    JSON.stringify({
      tool_name: 'Bash',
      tool_use_id: 't',
      transcript_path: '/t',
      tool_response: {},
    }),
  );

  expect([hook.exitCode, hook.stdout]).toStrictEqual([0, '{}\n']);
});

test('it pushes nothing, logs why and exits 0 for a hook input that is not JSON', async () => {
  const ctx = await setupTest();
  const hook = await ctx.run(['hook', 'post-tool-use'], 'not json');

  expect([hook.exitCode, hook.stdout, hook.hookLog]).toStrictEqual([
    0,
    '{}\n',
    [
      expect.stringContaining(
        'post-tool-use: The hook input is not the JSON of a PostToolUse hook',
      ),
    ],
  ]);
});

test('it lists the push log in readable text with --human', async () => {
  const ctx = await setupTest();
  const listed = await ctx.run(['pushes', 'list', '--human']);

  expect([listed.exitCode, listed.stdout]).toStrictEqual([0, 'No checks.\n']);
});
