import type { DecisionsDeps, RetractInput, WriteResult } from '../types.ts';
import { buildRetractedVersion } from '../versions/build-retracted-version.ts';
import { pickWriteTarget } from '../versions/pick-write-target.ts';
import { buildRequestHash } from './build-request-hash.ts';

// Appends a version that marks the decision as retracted and keeps its fields. A write that the
// store already holds returns the first write's result, before any other check.
export function retractDecision(deps: DecisionsDeps, input: RetractInput): Promise<WriteResult> {
  const requestHash = buildRequestHash('retract', input);

  return deps.store.transact(async (tx) => {
    const earlier = await tx.readWrite(requestHash);

    if (earlier !== null) {
      return earlier;
    }

    const versions = await tx.readDecision(input.decisionID);

    const target = pickWriteTarget(versions, {
      decisionID: input.decisionID,
      version: input.version,
      procedure: 'retract',
      restore: false,
    });

    if (target.kind !== 'target') {
      return target;
    }

    const writtenAt = new Date(deps.clock.now()).toISOString();

    const next = buildRetractedVersion(target.latest, input, writtenAt);

    await tx.appendVersion(next, requestHash);

    return { kind: 'retracted', decisionID: next.decisionID, version: next.version };
  });
}
