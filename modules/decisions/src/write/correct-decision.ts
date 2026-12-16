import { pickReplacesRefusal } from '../replaces/pick-replaces-refusal.ts';
import type { CorrectInput, DecisionsDeps, WriteResult } from '../types.ts';
import { buildCorrectedVersion } from '../versions/build-corrected-version.ts';
import { pickWhereRefusal } from '../versions/pick-where-refusal.ts';
import { pickWriteTarget } from '../versions/pick-write-target.ts';
import { buildRequestHash } from './build-request-hash.ts';

// Appends a version that applies `changes` to the latest one. A write that the store already holds
// returns the first write's result, before any other check.
export function correctDecision(deps: DecisionsDeps, input: CorrectInput): Promise<WriteResult> {
  const requestHash = buildRequestHash('correct', input);

  return deps.store.transact(async (tx) => {
    const earlier = await tx.readWrite(requestHash);

    if (earlier !== null) {
      return earlier;
    }

    const versions = await tx.readDecision(input.decisionID);

    const target = pickWriteTarget(versions, {
      decisionID: input.decisionID,
      version: input.version,
      procedure: 'correct',
      restore: input.restore === true,
    });

    if (target.kind !== 'target') {
      return target;
    }

    const writtenAt = new Date(deps.clock.now()).toISOString();

    const next = buildCorrectedVersion(target.latest, input, writtenAt);

    const latest = await tx.readLatest();

    const refusal =
      pickReplacesRefusal(next, latest) ??
      pickWhereRefusal(next.holds, next.where, target.first.writer.cwd);

    if (refusal !== null) {
      return refusal;
    }

    await tx.appendVersion(next, requestHash);

    return { kind: 'corrected', decisionID: next.decisionID, version: next.version };
  });
}
