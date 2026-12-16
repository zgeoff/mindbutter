import { expect, test } from 'bun:test';
import { collectAgentTexts } from './collect-agent-texts.ts';
import { buildClaudeRecord } from './test-utils/build-claude-record.ts';
import { buildCodexRecord } from './test-utils/build-codex-record.ts';

test('it reads each text block of a Claude Code assistant message', () => {
  const texts = collectAgentTexts(
    buildClaudeRecord([
      { type: 'text', text: "I'll add a changelog entry." },
      { type: 'text', text: 'Then I run the tests.' },
    ]),
  );

  expect(texts).toStrictEqual(["I'll add a changelog entry.", 'Then I run the tests.']);
});

test('it skips the thinking block of a Claude Code message', () => {
  const texts = collectAgentTexts(
    buildClaudeRecord([{ type: 'thinking', thinking: 'secret', signature: 'x' }]),
  );

  expect(texts).toStrictEqual([]);
});

test('it reads every string of a Claude Code tool input as a text of its own', () => {
  const texts = collectAgentTexts(
    buildClaudeRecord([
      {
        type: 'tool_use',
        id: 'toolu_1',
        name: 'Bash',
        input: { command: 'git commit -m "add changelog entry"', timeout: 5000, flags: ['-v'] },
      },
    ]),
  );

  expect(texts).toStrictEqual(['git commit -m "add changelog entry"', '-v']);
});

test('it skips the input of a mindbutter tool, which holds the decision being recorded', () => {
  const texts = collectAgentTexts(
    buildClaudeRecord([
      {
        type: 'tool_use',
        id: 'toolu_1',
        name: 'mcp__mindbutter__mindbutter_decisions_record',
        input: { title: 'Release notes', triggers: ['changelog entry'] },
      },
    ]),
  );

  expect(texts).toStrictEqual([]);
});

test('it skips a command that runs the mindbutter CLI, which holds the decision being recorded', () => {
  const texts = collectAgentTexts(
    buildClaudeRecord([
      {
        type: 'tool_use',
        id: 'toolu_1',
        name: 'Bash',
        input: { command: 'mindbutter decisions record --triggers "changelog entry"' },
      },
    ]),
  );

  expect(texts).toStrictEqual([]);
});

test.each([
  ['an argv array', ['mindbutter', 'decisions', 'record', '--triggers', 'changelog entry']],
  ['an argv array with a full path', ['/usr/local/bin/mindbutter', 'pushes', 'list']],
])('it skips a Codex shell call that runs the mindbutter CLI as %s', (_name, command) => {
  const texts = collectAgentTexts(
    buildCodexRecord({
      type: 'function_call',
      name: 'shell',
      arguments: JSON.stringify({ command, workdir: '/home/ada/src/kite' }),
    }),
  );

  expect(texts).toStrictEqual([]);
});

test('it reads a Codex shell call whose argv array only names a file called mindbutter decisions', () => {
  const texts = collectAgentTexts(
    buildCodexRecord({
      type: 'function_call',
      name: 'shell',
      arguments: JSON.stringify({ command: ['cat', 'mindbutter', 'decisions.md'] }),
    }),
  );

  expect(texts).toStrictEqual(['cat', 'mindbutter', 'decisions.md']);
});

test('it reads the text of a Codex assistant message', () => {
  const texts = collectAgentTexts(
    buildCodexRecord({
      type: 'message',
      role: 'assistant',
      content: [{ type: 'output_text', text: 'Adding the changelog entry.' }],
    }),
  );

  expect(texts).toStrictEqual(['Adding the changelog entry.']);
});

test('it skips a Codex message of the owner or the system', () => {
  const texts = collectAgentTexts(
    buildCodexRecord({
      type: 'message',
      role: 'user',
      content: [{ type: 'input_text', text: 'write a changelog entry' }],
    }),
  );

  expect(texts).toStrictEqual([]);
});

test('it reads the arguments of a Codex function call, which are JSON text', () => {
  const texts = collectAgentTexts(
    buildCodexRecord({
      type: 'function_call',
      name: 'shell',
      arguments: JSON.stringify({ command: ['bash', '-lc', 'echo changelog entry'] }),
      call_id: 'call_1',
    }),
  );

  expect(texts).toStrictEqual(['bash', '-lc', 'echo changelog entry']);
});

test('it reads the arguments of a Codex function call that are not JSON as they are', () => {
  const texts = collectAgentTexts(
    buildCodexRecord({ type: 'function_call', name: 'shell', arguments: 'echo changelog entry' }),
  );

  expect(texts).toStrictEqual(['echo changelog entry']);
});

test('it reads the input of a Codex custom tool call', () => {
  const texts = collectAgentTexts(
    buildCodexRecord({ type: 'custom_tool_call', name: 'apply_patch', input: '*** Begin Patch' }),
  );

  expect(texts).toStrictEqual(['*** Begin Patch']);
});

test('it skips a Codex call to a mindbutter tool', () => {
  const texts = collectAgentTexts(
    buildCodexRecord({
      type: 'function_call',
      name: 'mcp__mindbutter__mindbutter_decisions_record',
      arguments: JSON.stringify({ triggers: ['changelog entry'] }),
    }),
  );

  expect(texts).toStrictEqual([]);
});

test.each([
  ['an owner message of Claude Code', { type: 'user', message: { role: 'user', content: 'hi' } }],
  [
    'a tool result',
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result' }] } },
  ],
  [
    'an API request record',
    {
      type: 'api-request-blob',
      message: { role: 'system', content: [{ type: 'text', text: 'system' }] },
    },
  ],
  [
    'a Codex end-of-task event',
    { type: 'event_msg', payload: { type: 'task_complete', last_agent_message: 'done' } },
  ],
  ['a string', 'text'],
  ['null', null],
])('it reads nothing from %s', (_name, line) => {
  expect(collectAgentTexts(line)).toStrictEqual([]);
});

test('it reads a file path that holds the words of a mindbutter command', () => {
  const texts = collectAgentTexts(
    buildClaudeRecord([
      {
        type: 'tool_use',
        id: 'toolu_1',
        name: 'Read',
        input: { file_path: '/repo/mindbutter decisions.md' },
      },
    ]),
  );

  expect(texts).toStrictEqual(['/repo/mindbutter decisions.md']);
});
