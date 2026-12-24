import { expect, test } from 'bun:test';
import { buildModelCall } from './build-model-call.ts';

test('it builds an answered call with the fields given over it', () => {
  expect(buildModelCall({ model: 'haiku' })).toStrictEqual({
    job: 'short-reply-lines',
    model: 'haiku',
    inputTokens: 1,
    outputTokens: 1,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    durationMs: 1,
    isAnswered: true,
    reason: null,
  });
});
