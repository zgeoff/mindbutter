import { expect, test } from 'bun:test';
import { buildMockDecisionSummary } from './build-mock-decision-summary.ts';

test('it builds a current summary that overrides can change', () => {
  const summary = buildMockDecisionSummary({ title: 'Other' });

  expect(summary).toMatchObject({ state: 'current', title: 'Other' });
});
