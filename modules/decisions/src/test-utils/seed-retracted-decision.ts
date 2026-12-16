import invariant from 'tiny-invariant';
import type { DecisionsDeps, RecordInput, Written } from '../types.ts';
import { retractDecision } from '../write/retract-decision.ts';
import { buildMockRetractInput } from './build-mock-retract-input.ts';
import { seedDecision } from './seed-decision.ts';

// A recorded decision that an agent then retracted.
export async function seedRetractedDecision(
  deps: DecisionsDeps,
  input: Partial<RecordInput> = {},
): Promise<Written> {
  const recorded = await seedDecision(deps, input);

  const result = await retractDecision(
    deps,
    buildMockRetractInput({ decisionID: recorded.decisionID, version: recorded.version }),
  );

  invariant(result.kind === 'retracted', 'the seeded retraction is written');

  return result;
}
