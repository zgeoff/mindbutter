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
    kind: 'attach',
    call: {
      decisionID: 'dec_7Hq2',
      version: 1,
      transcriptPath: '/home/ada/.claude/projects/kite/s1.jsonl',
      toolUseID: 'toolu_01',
    },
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
    kind: 'attach',
    call: { decisionID: 'dec_7Hq2', version: 2 },
  });
});

test('it skips a tool that is not a mindbutter write', () => {
  const stdin = JSON.stringify({
    tool_name: 'Bash',
    tool_use_id: 'toolu_03',
    transcript_path: '/t.jsonl',
    tool_response: { stdout: 'ok' },
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({ kind: 'skip' });
});

test('it skips a mindbutter read tool', () => {
  const stdin = JSON.stringify({
    tool_name: 'mcp__mindbutter__mindbutter_decisions_get',
    tool_use_id: 'toolu_04',
    transcript_path: '/t.jsonl',
    tool_response: { decisionID: 'dec_a', version: 1 },
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({ kind: 'skip' });
});

test('it skips a write whose result holds no decision', () => {
  const stdin = JSON.stringify({
    tool_name: 'mcp__mindbutter__mindbutter_decisions_record',
    tool_use_id: 'toolu_05',
    transcript_path: '/t.jsonl',
    tool_response: [{ type: 'text', text: 'NO_REPO' }],
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({ kind: 'skip' });
});

test.each([[null], [undefined], ['']])(
  'it skips a write with the reason that the transcript path is %p',
  (transcriptPath) => {
    const stdin = JSON.stringify({
      tool_name: 'mcp__mindbutter__mindbutter_decisions_record',
      tool_use_id: 'toolu_06',
      transcript_path: transcriptPath,
      tool_response: { decisionID: 'dec_x', version: 1 },
    });

    expect(parsePostToolUseHook(stdin)).toStrictEqual({
      kind: 'skip',
      reason: 'The hook gave no transcript path, so the write has no transcript link.',
    });
  },
);

test.each([[''], ['not json'], ['{"tool_name":"Bash"}']])(
  'it reports the input %p as unreadable',
  (stdin) => {
    expect(parsePostToolUseHook(stdin)).toMatchObject({ kind: 'unreadable' });
  },
);

test.each([
  ['mcp__other__mindbutter_decisions_record'],
  ['mcp__other_mindbutter__mindbutter_decisions_record'],
  ['mcp__plugin_mindbutter_mindbutter__mindbutter_decisions_record'],
  ['mindbutter_decisions_record'],
])('it skips the tool %s, which is not of the server named mindbutter', (toolName) => {
  const stdin = JSON.stringify({
    tool_name: toolName,
    tool_use_id: 'toolu_09',
    transcript_path: '/t.jsonl',
    tool_response: { decisionID: 'dec_x', version: 1 },
  });

  expect(parsePostToolUseHook(stdin)).toMatchObject({ kind: 'skip' });
});

test('it attaches the source of a retraction through the mindbutter server', () => {
  const stdin = JSON.stringify({
    tool_name: 'mcp__mindbutter__mindbutter_decisions_retract',
    tool_use_id: 'toolu_10',
    transcript_path: '/t.jsonl',
    tool_response: { decisionID: 'dec_x', version: 2 },
  });

  expect(parsePostToolUseHook(stdin)).toStrictEqual({
    kind: 'attach',
    call: { decisionID: 'dec_x', version: 2, transcriptPath: '/t.jsonl', toolUseID: 'toolu_10' },
  });
});
