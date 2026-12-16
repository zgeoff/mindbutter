import type { TranscriptRead } from '../types.ts';

// A read of a transcript that gave these texts from one byte range, of a file that ends there
// unless `size` says otherwise.
export function buildMockTranscriptRead(
  texts: readonly string[],
  range: { readonly from?: number; readonly to?: number; readonly size?: number } = {},
): TranscriptRead {
  const to = range.to ?? 100;

  return { kind: 'read', texts, from: range.from ?? 0, to, size: range.size ?? to };
}
