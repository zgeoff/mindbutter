import { expect, test } from 'bun:test';
import { buildAgentRow } from './build-agent-row.ts';

test('it builds a row of one text block of a message of the agent', () => {
  expect(JSON.parse(buildAgentRow('Shall I?', 'msg-7'))).toStrictEqual({
    type: 'assistant',
    isSidechain: false,
    message: { id: 'msg-7', role: 'assistant', content: [{ type: 'text', text: 'Shall I?' }] },
  });
});
