import type { DecisionID, DecisionVectors } from '../types.ts';
import { buildSimilarity } from './build-similarity.ts';

const SIMILARITY_FLOOR = 0.3;

interface VectorTarget {
  readonly query: Int8Array;

  // Each decision that may match, with the version that its vectors must have.
  readonly versions: ReadonlyMap<DecisionID, number>;
}

// The decisions whose best chunk is at least SIMILARITY_FLOOR from the query, most similar first.
// A decision whose vectors encode an older version than its latest has none that count.
export function collectVectorMatches(
  stored: readonly DecisionVectors[],
  target: VectorTarget,
): DecisionID[] {
  return stored
    .filter((entry) => target.versions.get(entry.decisionID) === entry.version)
    .map((entry) => ({
      decisionID: entry.decisionID,
      similarity: Math.max(...entry.vectors.map((vector) => buildSimilarity(target.query, vector))),
    }))
    .filter((match) => match.similarity >= SIMILARITY_FLOOR)
    .toSorted(
      (left, right) =>
        right.similarity - left.similarity || left.decisionID.localeCompare(right.decisionID),
    )
    .map((match) => match.decisionID);
}
