import { expect, test } from 'bun:test';
import { buildClaudeRecord } from './build-claude-record.ts';

test('it wraps the content blocks in an assistant message', () => {
  expect(buildClaudeRecord([{ type: 'text', text: 'hi' }])).toStrictEqual({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'text', text: 'hi' }] },
  });
});
