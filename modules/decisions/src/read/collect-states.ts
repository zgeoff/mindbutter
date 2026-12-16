import type { DecisionID, LatestVersion, State } from '../types.ts';

export interface DecisionState {
  readonly state: State;
  readonly replacedBy: readonly DecisionID[];
}

// Works out each decision's state from the latest versions. A decision is retracted when its latest
// change is a retraction. Otherwise it is replaced when the latest version of a decision that isn't
// retracted lists it in `replaces`.
export function collectStates(
  latest: readonly Pick<LatestVersion, 'decisionID' | 'change' | 'replaces'>[],
): Map<DecisionID, DecisionState> {
  const replacedBy = new Map<DecisionID, DecisionID[]>();

  for (const version of latest) {
    if (version.change.kind === 'retracted') {
      continue;
    }

    for (const replaced of version.replaces) {
      replacedBy.set(replaced, [...(replacedBy.get(replaced) ?? []), version.decisionID]);
    }
  }

  return new Map(
    latest.map((version) => {
      const replacers = (replacedBy.get(version.decisionID) ?? []).toSorted();
      const state = pickState(version.change.kind === 'retracted', replacers.length);

      return [version.decisionID, { state, replacedBy: replacers }];
    }),
  );
}

function pickState(isRetracted: boolean, replacerCount: number): State {
  if (isRetracted) {
    return 'retracted';
  }

  return replacerCount > 0 ? 'replaced' : 'current';
}
