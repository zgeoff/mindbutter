import { expect, test } from 'bun:test';
import { getAgentText } from './get-agent-text.ts';
import { buildAgentRow } from './test-utils/build-agent-row.ts';

test('it joins the rows of the nearest agent message before the reply', () => {
  const rows = [
    buildAgentRow('Old news.', 'msg-1'),
    buildAgentRow('Two options.', 'msg-2'),
    buildAgentRow('Which one?', 'msg-2'),
    buildAgentRow('Said later.', 'msg-3'),
  ];

  expect(getAgentText(rows, 3)).toBe('Two options.\nWhich one?');
});

test('it looks past a row with no text', () => {
  expect(getAgentText([buildAgentRow('Which one?'), buildAgentRow('  ', 'msg-2')], 2)).toBe(
    'Which one?',
  );
});

test('it keeps the last 2000 characters', () => {
  const long = `start${'a'.repeat(2000)}`;

  expect(getAgentText([buildAgentRow(long)], 1)).toBe('a'.repeat(2000));
});

test('it returns an empty string with no agent message before the reply', () => {
  expect(getAgentText([buildAgentRow('Said later.')], 0)).toBe('');
});
