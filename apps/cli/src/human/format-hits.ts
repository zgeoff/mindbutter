import type { SummaryOutput } from './format-summaries.ts';

export type HitOutput = SummaryOutput & { readonly holdsHere: boolean };

// One line per hit, with a mark on a hit that does not hold where the caller works.
export function formatHits(hits: readonly HitOutput[]): string {
  if (hits.length === 0) {
    return 'No decisions match.';
  }

  return hits
    .map(
      (hit) =>
        `${hit.decisionID} [${hit.holds}] ${hit.title} (${hit.state})${hit.holdsHere ? '' : ' (not here)'}`,
    )
    .join('\n');
}
