import type { DecisionsDeps, RecordInput } from '../types.ts';
import { seedDecision } from './seed-decision.ts';
import { seedRetractedDecision } from './seed-retracted-decision.ts';

export function buildDecisionSeeder(deps: DecisionsDeps) {
  return {
    decision: (input?: Partial<RecordInput>) => seedDecision(deps, input),
    retractedDecision: (input?: Partial<RecordInput>) => seedRetractedDecision(deps, input),
  };
}
