import type { CompleteResult, CompletionCall, CompletionJob } from './types.ts';

interface Completion {
  readonly job: CompletionJob;

  // the name that was asked for
  readonly model: string;

  // null when the call threw
  readonly result: CompleteResult | null;
  readonly durationMs: number;
  readonly reason: string | null;
}

export function buildCompletionCall(completion: Completion): CompletionCall {
  const usage = completion.result?.usage;

  return {
    job: completion.job,
    model: completion.result?.model ?? completion.model,
    inputTokens: usage?.input_tokens ?? 0,
    outputTokens: usage?.output_tokens ?? 0,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage?.cache_creation_input_tokens ?? 0,
    durationMs: completion.durationMs,
    isAnswered: completion.reason === null,
    reason: completion.reason,
  };
}
