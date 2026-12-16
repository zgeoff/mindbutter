import type { CommitGuard } from '../types.ts';

// A guard with cursor 0 and no check in flight.
export function buildMockCommitGuard(overrides: Partial<CommitGuard> = {}): CommitGuard {
  return { expectedCursor: 0, inFlightSinceMs: Number.MAX_SAFE_INTEGER, ...overrides };
}
