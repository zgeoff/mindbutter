import type { TranscriptRead } from '../types.ts';

// A read of a transcript that gave these texts from one byte range.
export function buildMockTranscriptRead(
  texts: readonly string[],
  range: { readonly from?: number; readonly to?: number } = {},
): TranscriptRead {
  return { kind: 'read', texts, from: range.from ?? 0, to: range.to ?? 100 };
}
