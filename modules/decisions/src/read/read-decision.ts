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
export async function readDecision(
  deps: DecisionsDeps,
  decisionID: DecisionID,
): Promise<ReadResult> {
  const versions = await deps.store.readDecision(decisionID);

  const latest = versions.at(-1);

  if (latest === undefined) {
    return { kind: 'not-found', decisionID };
  }

  const everyLatest = await deps.store.readLatest();

  const states = collectStates(everyLatest);
  const state = states.get(decisionID);

  invariant(state !== undefined, 'a decision with versions has a latest version');

  return {
    kind: 'found',
    decision: {
      decisionID,
      where: latest.where,
      state: state.state,
      replacedBy: state.replacedBy,
      versions: versions.map((version) => toDecisionVersion(version)),
    },
  };
}

function toDecisionVersion(version: ReadVersion): DecisionVersion {
  const { decisionID: _, ...rest } = version;

  return rest;
}
