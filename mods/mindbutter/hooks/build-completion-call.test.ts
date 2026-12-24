import { expect, test } from 'bun:test';
import { buildCompletionCall } from './build-completion-call.ts';

test('it logs a call that threw under the name asked for, with no tokens', () => {
  const call = buildCompletionCall({
    job: 'changes-of-mind',
    model: 'opus',
    result: null,
    durationMs: 3,
    reason: 'unknown',
  });

  expect(call).toStrictEqual({
    job: 'changes-of-mind',
    model: 'opus',
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    durationMs: 3,
    isAnswered: false,
    reason: 'unknown',
  });
});
