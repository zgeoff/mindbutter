import type { LoggedMatch } from '../types.ts';

export function buildMockLoggedMatch(overrides: Partial<LoggedMatch> = {}): LoggedMatch {
  return {
    decisionID: 'dec_1',
    version: 1,
    phrase: 'changelog entry',
    outcome: 'pushed',
    ...overrides,
  };
}
