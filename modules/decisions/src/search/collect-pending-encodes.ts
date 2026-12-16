import type { DecisionID, DecisionVectors, LatestVersion } from '../types.ts';

// The decisions whose vectors are missing or encode an older version than the latest, newest
// recorded first.
export function collectPendingEncodes(
  candidates: readonly LatestVersion[],
  stored: readonly DecisionVectors[],
): DecisionID[] {
  const encoded = new Map(stored.map((entry) => [entry.decisionID, entry.version]));

  return candidates
    .filter((version) => (encoded.get(version.decisionID) ?? 0) < version.version)
    .toSorted(
      (left, right) =>
        right.recordedAt.localeCompare(left.recordedAt) ||
        left.decisionID.localeCompare(right.decisionID),
    )
    .map((version) => version.decisionID);
}
