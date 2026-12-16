import type { DecisionID, Holds, LatestVersion, Refusal, Where } from '../types.ts';
import { canCover } from './can-cover.ts';
import { findReplacesCycle } from './find-replaces-cycle.ts';

interface Candidate {
  // The decision being written. For a new decision, an ID that no version holds yet.
  readonly decisionID: DecisionID;
  readonly holds: Holds;
  readonly where: Where;
  readonly replaces: readonly DecisionID[];
}

// The first refusal for the links a version would write, in the order: an unknown ID, a link to a
// decision the candidate doesn't cover, a replacer that no longer covers the candidate, a cycle.
export function pickReplacesRefusal(
  candidate: Candidate,
  latest: readonly LatestVersion[],
): Refusal | null {
  const byID = new Map(latest.map((version) => [version.decisionID, version]));

  const unknown = candidate.replaces.find((decisionID) => !byID.has(decisionID));

  if (unknown !== undefined) {
    return { kind: 'not-found', decisionID: unknown };
  }

  const uncovered = candidate.replaces.find((decisionID) => {
    const target = byID.get(decisionID);

    return target !== undefined && !canCover(candidate, target);
  });

  if (uncovered !== undefined) {
    return { kind: 'replaces-wider', decisionID: uncovered };
  }

  const lostCover = latest.some(
    (version) =>
      version.change.kind !== 'retracted' &&
      version.replaces.includes(candidate.decisionID) &&
      !canCover(version, candidate),
  );

  if (lostCover) {
    return { kind: 'replaces-wider', decisionID: candidate.decisionID };
  }

  const links = new Map<DecisionID, readonly DecisionID[]>([
    ...latest.map((version): [DecisionID, readonly DecisionID[]] => [
      version.decisionID,
      version.replaces,
    ]),
    [candidate.decisionID, candidate.replaces],
  ]);

  const cycle = findReplacesCycle(links, candidate.decisionID);

  return cycle === null ? null : { kind: 'replaces-cycle', decisionIDs: cycle };
}
