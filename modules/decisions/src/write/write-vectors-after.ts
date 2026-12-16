import { writeDecisionVectors } from '../search/write-decision-vectors.ts';
import type { DecisionsDeps, WriteResult } from '../types.ts';

// After a record or a correction commits, encodes the new version and stores its vectors. The write
// stands whatever the encoder does: a failure is reported, and search encodes the decision later.
export async function writeVectorsAfter(
  deps: DecisionsDeps,
  result: WriteResult,
): Promise<WriteResult> {
  if (deps.semantic === undefined || (result.kind !== 'recorded' && result.kind !== 'corrected')) {
    return result;
  }

  try {
    await writeDecisionVectors(deps, deps.semantic, [result.decisionID], Number.POSITIVE_INFINITY);
  } catch (error) {
    deps.semantic.onError(error);
  }

  return result;
}
