import type { DecisionID, Refusal, StoredVersion } from '../types.ts';

interface WriteTarget {
  readonly kind: 'target';
  readonly first: StoredVersion;
  readonly latest: StoredVersion;
}

interface TargetRequest {
  readonly decisionID: DecisionID;
  readonly version: number;

  // Whether the write is a retraction, or a correction that restores.
  readonly procedure: 'retract' | 'correct';

  readonly restore: boolean;
}

// The version that a correction or a retraction builds on, or the first refusal: an unknown
// decision, a retracted one, or a version that isn't the latest.
export function pickWriteTarget(
  versions: readonly StoredVersion[],
  request: TargetRequest,
): WriteTarget | Refusal {
  const first = versions.at(0);
  const latest = versions.at(-1);

  if (first === undefined || latest === undefined) {
    return { kind: 'not-found', decisionID: request.decisionID };
  }

  if (latest.change.kind === 'retracted' && request.procedure === 'retract') {
    return { kind: 'already-retracted', decisionID: request.decisionID };
  }

  if (latest.change.kind === 'retracted' && !request.restore) {
    return { kind: 'needs-restore', decisionID: request.decisionID };
  }

  if (latest.version !== request.version) {
    return { kind: 'stale-version', decisionID: request.decisionID, current: latest.version };
  }

  return { kind: 'target', first, latest };
}
