import invariant from 'tiny-invariant';
import type {
  DecisionID,
  DecisionVersion,
  DecisionsDeps,
  ReadResult,
  ReadVersion,
} from '../types.ts';
import { collectStates } from './collect-states.ts';

// Reads every version of a decision, with its state worked out from the latest versions of all.
// Both reads run against one snapshot, so the versions and the state always coexisted.
export function readDecision(deps: DecisionsDeps, decisionID: DecisionID): Promise<ReadResult> {
  return deps.store.readSnapshot<ReadResult>(async (snapshot) => {
    const versions = await snapshot.readDecision(decisionID);

    const last = versions.at(-1);

    if (last === undefined) {
      return { kind: 'not-found', decisionID };
    }

    const everyLatest = await snapshot.readLatest();

    const state = collectStates(everyLatest).get(decisionID);

    invariant(state !== undefined, 'a decision with versions has a latest version');

    return {
      kind: 'found',
      decision: {
        decisionID,
        where: last.where,
        state: state.state,
        replacedBy: state.replacedBy,
        versions: versions.map((version) => toDecisionVersion(version)),
      },
    };
  });
}

function toDecisionVersion(version: ReadVersion): DecisionVersion {
  const { decisionID: _, ...rest } = version;

  return rest;
}
