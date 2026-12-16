import invariant from 'tiny-invariant';
import type {
  DecisionID,
  DecisionVersion,
  DecisionsDeps,
  ReadResult,
  ReadVersion,
} from '../types.ts';
import { collectStates } from './collect-states.ts';

const MAX_ATTEMPTS = 5;

// Reads every version of a decision, with its state worked out from the latest versions of all.
// The two reads are separate calls on the store, so a write can land between them. The read repeats
// until the latest version it saw is the last version it holds.
export async function readDecision(
  deps: DecisionsDeps,
  decisionID: DecisionID,
): Promise<ReadResult> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const versions = await deps.store.readDecision(decisionID);

    const last = versions.at(-1);

    if (last === undefined) {
      return { kind: 'not-found', decisionID };
    }

    const everyLatest = await deps.store.readLatest();

    const seen = everyLatest.find((version) => version.decisionID === decisionID);

    if (seen?.version === last.version) {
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
    }
  }

  throw new Error(`decision ${decisionID} kept changing while it was read`);
}

function toDecisionVersion(version: ReadVersion): DecisionVersion {
  const { decisionID: _, ...rest } = version;

  return rest;
}
