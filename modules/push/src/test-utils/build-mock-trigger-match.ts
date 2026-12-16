import type { TriggerMatch } from '../types.ts';

export function buildMockTriggerMatch(overrides: Partial<TriggerMatch> = {}): TriggerMatch {
  return {
    decisionID: 'dec_mock0001',
    version: 1,
    title: 'Release notes name each change a user can see',
    decision: 'Every release note lists each change a user can see, in plain words.',
    why: 'Users read the notes to decide whether to upgrade.',
    recordedAt: '2026-12-01T09:30:00.000Z',
    triggers: ['release notes'],
    phrases: ['release notes'],
    ...overrides,
  };
}
