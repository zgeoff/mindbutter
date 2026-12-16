import type { Rejected } from '../types.ts';

interface TextFields {
  readonly title: string;
  readonly decision: string;
  readonly why: string;
  readonly rejected: readonly Rejected[];
}

// The text of a decision that the encoder reads: its title, decision, why and rejected options, a
// line each. Both store adapters build what `readTexts` returns with it.
export function buildDecisionText(fields: TextFields): string {
  return [
    fields.title,
    fields.decision,
    fields.why,
    ...fields.rejected.map((rejected) => `${rejected.option}: ${rejected.why}`),
  ].join('\n');
}
