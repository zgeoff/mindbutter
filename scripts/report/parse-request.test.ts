import { expect, test } from 'bun:test';
import { parseRequest } from './parse-request.ts';

test('it reads the model, the time and the size of the prompt', () => {
  const request = parseRequest({
    type: 'assistant',
    timestamp: '2026-03-01T10:00:00.000Z',
    message: {
      id: 'msg-1',
      model: 'claude-sonnet-5-6',
      usage: { input_tokens: 1, cache_read_input_tokens: 2, cache_creation_input_tokens: 3 },
    },
  });

  expect(request).toStrictEqual({
    id: 'msg-1',
    model: 'claude-sonnet-5-6',
    atMs: Date.parse('2026-03-01T10:00:00.000Z'),
    promptTokens: 6,
  });
});

test.each([
  ['a sidechain row', { isSidechain: true }],
  ['a row of the user', { type: 'user' }],
  ['a row Claude Code wrote', { message: { id: 'msg-1', model: '<synthetic>' } }],
])('it returns null for %s', (_name, fields) => {
  const row = {
    type: 'assistant',
    timestamp: '2026-03-01T10:00:00.000Z',
    message: { id: 'msg-1', model: 'claude-sonnet-5-6' },
    ...fields,
  };

  expect(parseRequest(row)).toBeNull();
});
