import { expect, test } from 'bun:test';
import { parsePostToolUseHook } from './parse-post-tool-use-hook.ts';

test('it attaches the source of an MCP write whose result is structured', () => {
  const stdin = JSON.stringify({
    tool_name: 'mcp__mindbutter__mindbutter_decisions_record',
    tool_use_id: 'toolu_01',
    transcript_path: '/home/ada/.claude/projects/kite/s1.jsonl',
    tool_response: { structuredContent: { kind: 'recorded', decisionID: 'dec_7Hq2', version: 1 } },
  });

  expect(parsePostToolUseHook(stdin)).toStrictEqual({
    kind: 'tool',
    event: 'PostToolUse',
    attach: {
      decisionID: 'dec_7Hq2',
      version: 1,
      transcriptPath: '/home/ada/.claude/projects/kite/s1.jsonl',
      toolUseID: 'toolu_01',
    },
    check: null,
  });
});

test('it reads the decision from a text block that holds JSON', () => {
  const stdin = JSON.stringify({
    tool_name: 'mcp__mindbutter__mindbutter_decisions_correct',
    tool_use_id: 'toolu_02',
    transcript_path: '/t.jsonl',
    tool_response: [
      { type: 'text', text: '{"kind":"corrected","decisionID":"dec_7Hq2","version":2}' },
    ],
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({
    attach: { decisionID: 'dec_7Hq2', version: 2 },
  });
});

test('it attaches the source of a retraction through the mindbutter server', () => {
  const stdin = JSON.stringify({
    tool_name: 'mcp__mindbutter__mindbutter_decisions_retract',
    tool_use_id: 'toolu_10',
    transcript_path: '/t.jsonl',
    tool_response: { decisionID: 'dec_x', version: 2 },
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({
    attach: { decisionID: 'dec_x', version: 2, transcriptPath: '/t.jsonl', toolUseID: 'toolu_10' },
  });
});

test('it gives the push check the session, folder and transcript of any other tool', () => {
  const stdin = JSON.stringify({
    session_id: 's1',
    cwd: '/home/ada/src/kite',
    hook_event_name: 'PostToolUse',
    tool_name: 'Bash',
    tool_use_id: 'toolu_03',
    transcript_path: '/t.jsonl',
    tool_response: { stdout: 'ok' },
  });

  expect(parsePostToolUseHook(stdin)).toStrictEqual({
    kind: 'tool',
    event: 'PostToolUse',
    attach: null,
    check: {
      sessionID: 's1',
      cwd: '/home/ada/src/kite',
      transcriptPath: '/t.jsonl',
      moment: 'tool',
      prompt: null,
    },
  });
});

test('it runs the same push check for a failed tool, and keeps the event name', () => {
  const stdin = JSON.stringify({
    session_id: 's1',
    cwd: '/home/ada/src/kite',
    hook_event_name: 'PostToolUseFailure',
    tool_name: 'Bash',
    tool_use_id: 'toolu_03',
    transcript_path: '/t.jsonl',
    error: 'Exit code 1',
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({
    event: 'PostToolUseFailure',
    check: { moment: 'tool' },
  });
});

test.each([
  ['an MCP write tool of mindbutter', 'mcp__mindbutter__mindbutter_decisions_record'],
  ['an MCP read tool of mindbutter', 'mcp__mindbutter__mindbutter_pushes_list'],
  [
    'a tool of mindbutter under another server name',
    'mcp__plugin_mindbutter__mindbutter_decisions_get',
  ],
])('it gives no push check for %s', (_name, toolName) => {
  const stdin = JSON.stringify({
    session_id: 's1',
    cwd: '/home/ada/src/kite',
    tool_name: toolName,
    tool_use_id: 'toolu_04',
    transcript_path: '/t.jsonl',
    tool_response: { decisionID: 'dec_a', version: 1 },
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({ check: null });
});

test.each([
  ['no session', { session_id: undefined }],
  ['no folder', { cwd: undefined }],
  ['a null transcript path', { transcript_path: null }],
  ['an empty transcript path', { transcript_path: '' }],
])('it gives no push check and no source for a hook with %s', (_name, change) => {
  const stdin = JSON.stringify({
    session_id: 's1',
    cwd: '/home/ada/src/kite',
    tool_name: 'mcp__mindbutter__mindbutter_decisions_record',
    tool_use_id: 'toolu_06',
    transcript_path: '/t.jsonl',
    tool_response: { decisionID: 'dec_x', version: 1 },
    ...change,
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({ check: null });
});

test.each([[null], [undefined], ['']])(
  'it attaches no source of a write when the transcript path is %p',
  (transcriptPath) => {
    const stdin = JSON.stringify({
      tool_name: 'mcp__mindbutter__mindbutter_decisions_record',
      tool_use_id: 'toolu_06',
      transcript_path: transcriptPath,
      tool_response: { decisionID: 'dec_x', version: 1 },
    });

    expect(parsePostToolUseHook(stdin)).toMatchObject({ attach: null });
  },
);

test('it attaches no source for a write whose result holds no decision', () => {
  const stdin = JSON.stringify({
    tool_name: 'mcp__mindbutter__mindbutter_decisions_record',
    tool_use_id: 'toolu_05',
    transcript_path: '/t.jsonl',
    tool_response: [{ type: 'text', text: 'NO_REPO' }],
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({ attach: null });
});

test.each([
  ['mcp__other__mindbutter_decisions_record'],
  ['mcp__other_mindbutter__mindbutter_decisions_record'],
  ['mcp__plugin_mindbutter_mindbutter__mindbutter_decisions_record'],
  ['mindbutter_decisions_record'],
])(
  'it attaches no source for the tool %s, which is not of the server named mindbutter',
  (toolName) => {
    const stdin = JSON.stringify({
      tool_name: toolName,
      tool_use_id: 'toolu_09',
      transcript_path: '/t.jsonl',
      tool_response: { decisionID: 'dec_x', version: 1 },
    });

    expect(parsePostToolUseHook(stdin)).toMatchObject({ attach: null });
  },
);

test.each([[''], ['not json'], ['{"tool_name":"Bash"}']])(
  'it reports the input %p as unreadable',
  (stdin) => {
    expect(parsePostToolUseHook(stdin)).toMatchObject({ kind: 'unreadable' });
  },
);
