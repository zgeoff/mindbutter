import type { TriggerMatch } from '../types.ts';

export function buildMockTriggerMatch(overrides: Partial<TriggerMatch> = {}): TriggerMatch {
  return {
    decisionID: 'dec_mock0001',
    version: 1,
    recordedAt: '2026-12-01T09:30:00.000Z',
    wordCounts: new Map([['release notes', 2]]),
    phrases: ['release notes'],
    ...overrides,
  };
}
