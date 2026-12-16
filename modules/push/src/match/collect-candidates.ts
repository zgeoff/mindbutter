import { collectStates, rungAt } from '@mindbutter/decisions';
import type { DecisionID, LatestVersion, Where } from '@mindbutter/decisions';
import type { Candidate } from './types.ts';

// The current decisions that `rungAt` places at `where`, including one the index shows by title
// only. A decision in `alsoDecisionIDs` is kept even with no trigger phrases. Any other decision
// needs at least one.
export function collectCandidates(
  latest: readonly LatestVersion[],
  where: Where,
  alsoDecisionIDs: readonly DecisionID[],
): Candidate[] {
  const states = collectStates(latest);

  const also = new Set(alsoDecisionIDs);

  return latest.flatMap((version) => {
    if (states.get(version.decisionID)?.state !== 'current') {
      return [];
    }

    if (rungAt(version, where) === null) {
      return [];
    }

    if (version.triggers.length === 0 && !also.has(version.decisionID)) {
      return [];
    }

    return [
      {
        decisionID: version.decisionID,
        version: version.version,
        recordedAt: version.recordedAt,
        triggers: version.triggers,
      },
    ];
  });
}
