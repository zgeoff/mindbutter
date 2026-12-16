import { expect, test } from 'bun:test';
import { buildMockDecisionText } from './build-mock-decision-text.ts';

test('it builds a decision text with the overrides applied', () => {
  expect(buildMockDecisionText({ title: 'Ship on Fridays' })).toStrictEqual({
    decisionID: 'dec_mock0001',
    version: 1,
    title: 'Ship on Fridays',
    decision: 'Every release note lists each change a user can see, in plain words.',
    why: 'Users read the notes to decide whether to upgrade.',
  });
});
