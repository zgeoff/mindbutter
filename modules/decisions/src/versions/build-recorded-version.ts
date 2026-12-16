import type { DecisionID, RecordInput, StoredVersion, Where } from '../types.ts';

// Version 1 of a new decision. `where` comes from the place the writer is in, whatever `holds` says.
export function buildRecordedVersion(
  decisionID: DecisionID,
  input: RecordInput,
  where: Where,
  writtenAt: string,
): StoredVersion {
  return {
    decisionID,
    version: 1,
    change: { kind: 'recorded' },
    title: input.title,
    decision: input.decision,
    why: input.why,
    rejected: input.rejected,
    holds: input.holds,
    replaces: input.replaces,
    triggers: input.triggers,
    ownerWords: input.ownerWords,
    writer: {
      cwd: input.cwd,
      sessionID: input.sessionID,
      agent: input.agent,
      writtenAt,
    },
    where,
  };
}
