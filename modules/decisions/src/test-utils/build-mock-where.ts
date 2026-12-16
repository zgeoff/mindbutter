import type { Where } from '../types.ts';

export function buildMockWhere(overrides: Partial<Where> = {}): Where {
  return {
    repo: 'github.com/acme/kite',
    branch: 'retry-queue',
    sessionID: 's1',
    ...overrides,
  };
}
