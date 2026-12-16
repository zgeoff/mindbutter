import invariant from 'tiny-invariant';
import type { DecisionsDeps, RecordInput, Written } from '../types.ts';
import { recordDecision } from '../write/record-decision.ts';
import { buildMockRecordInput } from './build-mock-record-input.ts';

// A recorded decision, still current.
export async function seedDecision(
  deps: DecisionsDeps,
  input: Partial<RecordInput> = {},
): Promise<Written> {
  const result = await recordDecision(deps, buildMockRecordInput(input));

  invariant(result.kind === 'recorded', 'the seeded record is written');

  return result;
}
