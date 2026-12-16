import type { CorrectInput, StoredVersion } from '../types.ts';

// The version after `latest`: its fields with `changes` applied, written by the correction's writer.
export function buildCorrectedVersion(
  latest: StoredVersion,
  input: CorrectInput,
  writtenAt: string,
): StoredVersion {
  return {
    ...latest,
    ...input.changes,
    version: latest.version + 1,
    change: { kind: 'corrected', reason: input.reason },
    writer: {
      cwd: input.cwd,
      sessionID: input.sessionID,
      agent: input.agent,
      writtenAt,
    },
  };
}
