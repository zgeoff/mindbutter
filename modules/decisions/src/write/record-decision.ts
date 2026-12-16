import { pickReplacesRefusal } from '../replaces/pick-replaces-refusal.ts';
import type { DecisionsDeps, RecordInput, WriteResult } from '../types.ts';
import { buildRecordedVersion } from '../versions/build-recorded-version.ts';
import { buildWhere } from '../versions/build-where.ts';
import { pickWhereRefusal } from '../versions/pick-where-refusal.ts';
import { buildRequestHash } from './build-request-hash.ts';

// Writes version 1 of a new decision. A write that the store already holds returns the first
// write's result, before any other check.
export function recordDecision(deps: DecisionsDeps, input: RecordInput): Promise<WriteResult> {
  const requestHash = buildRequestHash('record', input);

  return deps.store.transact(async (tx) => {
    const earlier = await tx.readWrite(requestHash);

    if (earlier !== null) {
      return earlier;
    }

    const read = await deps.workspace.read(input.cwd);

    const where = buildWhere(read, input.sessionID);
    const decisionID = deps.newDecisionID();

    // A new ID that links to nothing has no links to check, so it needs no read of the store.
    const latest = input.replaces.length === 0 ? [] : await tx.readLatest();

    const refusal =
      pickReplacesRefusal(
        { decisionID, holds: input.holds, where, replaces: input.replaces },
        latest,
      ) ?? pickWhereRefusal(input.holds, where, input.cwd);

    if (refusal !== null) {
      return refusal;
    }

    const writtenAt = new Date(deps.clock.now()).toISOString();

    await tx.appendVersion(buildRecordedVersion(decisionID, input, where, writtenAt), requestHash);

    return { kind: 'recorded', decisionID, version: 1 };
  });
}
