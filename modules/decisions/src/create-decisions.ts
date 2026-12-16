import { readDecision } from './read/read-decision.ts';
import type { Decisions, DecisionsDeps } from './types.ts';
import { attachSource } from './write/attach-source.ts';
import { correctDecision } from './write/correct-decision.ts';
import { recordDecision } from './write/record-decision.ts';
import { retractDecision } from './write/retract-decision.ts';

// The decisions module: every rule about writing and reading decisions, on the ports it is given.
export function createDecisions(deps: DecisionsDeps): Decisions {
  return {
    record: (input) => recordDecision(deps, input),
    correct: (input) => correctDecision(deps, input),
    retract: (input) => retractDecision(deps, input),
    read: (decisionID) => readDecision(deps, decisionID),
    attachSource: (input) => attachSource(deps, input),
  };
}
