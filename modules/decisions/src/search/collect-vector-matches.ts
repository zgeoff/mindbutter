import type { DecisionID, DecisionVectors } from '../types.ts';
import { buildSimilarity } from './build-similarity.ts';

const SIMILARITY_FLOOR = 0.3;

interface VectorTarget {
  readonly query: Int8Array;

  // Each decision that may match, with the version that its vectors must have.
  readonly versions: ReadonlyMap<DecisionID, number>;
}

export interface VectorMatch {
  readonly decisionID: DecisionID;

  // The index of the decision's chunk that is most like the query.
  readonly chunk: number;
}

// The decisions whose best chunk is at least SIMILARITY_FLOOR from the query, most similar first.
// A decision whose vectors encode an older version than its latest has none that count.
export function collectVectorMatches(
  stored: readonly DecisionVectors[],
  target: VectorTarget,
): VectorMatch[] {
  return stored
    .filter((entry) => target.versions.get(entry.decisionID) === entry.version)
    .flatMap((entry) => {
      const chunks = entry.vectors
        .map((vector, chunk) => ({ chunk, similarity: buildSimilarity(target.query, vector) }))
        .toSorted((left, right) => right.similarity - left.similarity || left.chunk - right.chunk);

      const [best] = chunks;

      return best === undefined || best.similarity < SIMILARITY_FLOOR
        ? []
        : [{ decisionID: entry.decisionID, chunk: best.chunk, similarity: best.similarity }];
    })
    .toSorted(
      (left, right) =>
        right.similarity - left.similarity || left.decisionID.localeCompare(right.decisionID),
    )
    .map((match) => ({ decisionID: match.decisionID, chunk: match.chunk }));
}
