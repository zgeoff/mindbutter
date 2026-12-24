import type { CompleteResult } from '../types.ts';

// An answered model call.
export function buildCompletion(text: string): CompleteResult {
  return {
    isAnswered: true,
    text,
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  };
}
