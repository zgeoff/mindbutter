import type { Candidate } from '../match/types.ts';

export function buildMockCandidate(
  decisionID: string,
  triggers: readonly string[],
  overrides: Partial<Candidate> = {},
): Candidate {
  return { decisionID, version: 1, recordedAt: '2026-12-01T09:30:00.000Z', triggers, ...overrides };
}
