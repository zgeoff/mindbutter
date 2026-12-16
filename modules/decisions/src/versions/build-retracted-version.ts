import type { RetractInput, StoredVersion } from '../types.ts';

// The version after `latest`: its fields unchanged, marked as retracted.
export function buildRetractedVersion(
  latest: StoredVersion,
  input: RetractInput,
  writtenAt: string,
): StoredVersion {
  return {
    ...latest,
    version: latest.version + 1,
    change: { kind: 'retracted', reason: input.reason },
    writer: {
      cwd: input.cwd,
      sessionID: input.sessionID,
      agent: input.agent,
      writtenAt,
    },
  };
}
