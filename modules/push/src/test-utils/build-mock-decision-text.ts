import type { DecisionText } from '../types.ts';

export function buildMockDecisionText(overrides: Partial<DecisionText> = {}): DecisionText {
  return {
    decisionID: 'dec_mock0001',
    version: 1,
    title: 'Release notes name each change a user can see',
    decision: 'Every release note lists each change a user can see, in plain words.',
    why: 'Users read the notes to decide whether to upgrade.',
    ...overrides,
  };
}
