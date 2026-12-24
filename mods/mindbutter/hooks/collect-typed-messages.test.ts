import { expect, test } from 'bun:test';
import { collectTypedMessages } from './collect-typed-messages.ts';
import { buildTypedRow } from './test-utils/build-typed-row.ts';

test('it keeps typed and queued messages, each with the count of agent rows before it', () => {
  const agentRow = '{"type":"assistant","message":{"content":[{"type":"text","text":"Ready."}]}}';

  const collected = collectTypedMessages([
    buildTypedRow({ uuid: 'u1', text: 'rake the leaves' }),
    agentRow,
    buildTypedRow({ uuid: 'u2', text: 'then mow', promptSource: 'queued' }),
  ]);

  expect(collected).toStrictEqual({
    messages: [
      { id: 'u1', text: 'rake the leaves', agentRowsBefore: 0 },
      { id: 'u2', text: 'then mow', agentRowsBefore: 1 },
    ],
    agentRows: [agentRow],
  });
});

test('it keeps one copy of a message written twice under two uuids', () => {
  const collected = collectTypedMessages([
    buildTypedRow({ uuid: 'u1', promptId: 'p1', text: 'rake the leaves' }),
    buildTypedRow({ uuid: 'u2', promptId: 'p1', text: 'rake the leaves' }),
  ]);

  expect(collected.messages).toStrictEqual([
    { id: 'u1', text: 'rake the leaves', agentRowsBefore: 0 },
  ]);
});

test('it keeps two messages that share a prompt ID', () => {
  const collected = collectTypedMessages([
    buildTypedRow({ uuid: 'u1', promptId: 'p1', text: 'rake the leaves' }),
    buildTypedRow({ uuid: 'u2', promptId: 'p1', text: 'and bag them' }),
  ]);

  expect(collected.messages.map((message) => message.text)).toStrictEqual([
    'rake the leaves',
    'and bag them',
  ]);
});

test('it keeps both copies of a text typed twice under two prompt IDs', () => {
  const collected = collectTypedMessages([
    buildTypedRow({ uuid: 'u1', text: 'again' }),
    buildTypedRow({ uuid: 'u2', text: 'again' }),
  ]);

  expect(collected.messages).toHaveLength(2);
});

test('it joins text blocks and removes system reminders', () => {
  const row = JSON.stringify({
    type: 'user',
    uuid: 'u1',
    promptSource: 'typed',
    message: {
      content: [
        { type: 'text', text: '<system-reminder>\nnote\n</system-reminder>\nprune the roses' },
        { type: 'image' },
        { type: 'text', text: 'on Friday' },
      ],
    },
  });

  expect(collectTypedMessages([row]).messages.map((message) => message.text)).toStrictEqual([
    'prune the roses\non Friday',
  ]);
});

test.each([
  ['a sidechain row', { isSidechain: true }],
  ['a meta row', { isMeta: true }],
  ['a compact summary', { isCompactSummary: true }],
  ['a prompt the user did not type', { promptSource: 'sdk' }],
  ['a row with no uuid', { uuid: undefined }],
  ['a tool result', { message: { content: [{ type: 'tool_result' }] } }],
  ['a command', { message: { content: '<command-name>/clear</command-name>' } }],
  ['an interruption', { message: { content: '[Request interrupted by user]' } }],
  ['only a reminder', { message: { content: '<system-reminder>x</system-reminder>' } }],
])('it skips %s', (_name, fields) => {
  const row = JSON.stringify({
    type: 'user',
    uuid: 'u1',
    promptSource: 'typed',
    message: { content: 'rake the leaves' },
    ...fields,
  });

  expect(collectTypedMessages([row]).messages).toStrictEqual([]);
});

test('it skips a line that is not JSON', () => {
  expect(collectTypedMessages(['{"promptSource":"typed", cut off']).messages).toStrictEqual([]);
});

test('it keeps one entry for a row ID written with two texts and no prompt ID', () => {
  const rows = ['rake the leaves', 'rake the lawn'].map((content) =>
    JSON.stringify({ type: 'user', uuid: 'u1', promptSource: 'typed', message: { content } }),
  );

  expect(collectTypedMessages(rows).messages).toStrictEqual([
    { id: 'u1', text: 'rake the leaves', agentRowsBefore: 0 },
  ]);
});

test('it keeps one entry for a row ID written under two prompt IDs', () => {
  const collected = collectTypedMessages([
    buildTypedRow({ uuid: 'u1', promptId: 'p1', text: 'rake the leaves' }),
    buildTypedRow({ uuid: 'u1', promptId: 'p2', text: 'rake the lawn' }),
  ]);

  expect(collected.messages).toStrictEqual([
    { id: 'u1', text: 'rake the leaves', agentRowsBefore: 0 },
  ]);
});
