import type { Entry, FillStep, Scores } from './types.ts';

// The entries that fill the space, each with the step that let it in. An entry costs its text and
// one line break. One that doesn't fit is passed over, and a shorter one after it can still go in.
export function pickEntries(
  entries: readonly Entry[],
  changedIDs: ReadonlySet<string>,
  scores: Scores,
  limit: number,
): ReadonlyMap<string, FillStep> {
  const picked = new Map<string, FillStep>();

  let used = 0;

  const fill = (candidates: readonly Entry[], step: FillStep, end: number): void => {
    for (const entry of candidates) {
      const cost = entry.text.length + 1;

      if (!picked.has(entry.id) && used + cost <= end) {
        picked.set(entry.id, step);

        used += cost;
      }
    }
  };

  const newestFirst = entries.toReversed();

  fill(
    newestFirst.filter((entry) => changedIDs.has(entry.id)),
    'change-of-mind',
    limit,
  );

  fill(newestFirst, 'newest', used + Math.floor((limit - used) / 2));

  // the sort keeps the newer first of two equal scores
  const scored = newestFirst
    .filter((entry) => Object.hasOwn(scores, entry.id))
    .toSorted((left, right) => (scores[right.id] ?? 0) - (scores[left.id] ?? 0));

  fill(scored, 'scored', limit);
  fill(newestFirst, 'newest', limit);

  return picked;
}
