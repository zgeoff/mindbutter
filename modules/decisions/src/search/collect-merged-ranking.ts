import type { DecisionID } from '../types.ts';

const RRF_K = 60;

// Merges rankings, each best first, by reciprocal rank fusion: a decision scores the sum of
// 1 / (k + rank) over the rankings that hold it, and one on a tie goes first in the earlier ranking.
export function collectMergedRanking(rankings: readonly (readonly DecisionID[])[]): DecisionID[] {
  const scores = new Map<DecisionID, number>();

  for (const ranking of rankings) {
    for (const [index, decisionID] of ranking.entries()) {
      scores.set(decisionID, (scores.get(decisionID) ?? 0) + 1 / (RRF_K + index + 1));
    }
  }

  // Map order is the order of first appearance, and a sort keeps equal scores in that order.
  return [...scores]
    .toSorted((left, right) => right[1] - left[1])
    .map(([decisionID]) => decisionID);
}
