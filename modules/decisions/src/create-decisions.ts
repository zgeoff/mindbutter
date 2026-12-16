import { listDecisions } from './read/list-decisions.ts';
import { readDecision } from './read/read-decision.ts';
import { readIndex } from './read/read-index.ts';
import { readSearch } from './read/read-search.ts';
import type { Decisions, DecisionsDeps } from './types.ts';
import { attachSource } from './write/attach-source.ts';
import { correctDecision } from './write/correct-decision.ts';
import { recordDecision } from './write/record-decision.ts';
import { retractDecision } from './write/retract-decision.ts';
import { writeVectorsAfter } from './write/write-vectors-after.ts';

// The decisions module: every rule about writing and reading decisions, on the ports it is given.
export function createDecisions(deps: DecisionsDeps): Decisions {
  return {
    record: async (input) => {
      const result = await recordDecision(deps, input);

      return writeVectorsAfter(deps, result);
    },
    correct: async (input) => {
      const result = await correctDecision(deps, input);

      return writeVectorsAfter(deps, result);
    },
    retract: (input) => retractDecision(deps, input),
    read: (decisionID) => readDecision(deps, decisionID),
    attachSource: (input) => attachSource(deps, input),
    list: (input) => listDecisions(deps, input),
    readSearch: (input) => readSearch(deps, input),
    readIndex: (place) => readIndex(deps, place),
  };
}
