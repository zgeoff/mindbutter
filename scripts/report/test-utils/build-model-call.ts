import type { CompletionCall } from '../../../mods/mindbutter/hooks/types.ts';

// An answered call for the lines on short replies.
export function buildModelCall(overrides: Partial<CompletionCall> = {}): CompletionCall {
  return {
    job: 'short-reply-lines',
    model: 'sonnet',
    inputTokens: 1,
    outputTokens: 1,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    durationMs: 1,
    isAnswered: true,
    reason: null,
    ...overrides,
  };
}
