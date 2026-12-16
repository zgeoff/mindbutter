import { expect, test } from 'bun:test';
import { buildMockIndexedDecisions } from './build-mock-indexed-decisions.ts';

test('it builds the decisions of one rung, each recorded after the last', () => {
  const decisions = buildMockIndexedDecisions('repo', 2, 5);

  expect(
    decisions.map((entry) => [entry.summary.decisionID, entry.summary.title, entry.rung]),
  ).toStrictEqual([
    ['dec_repo0000', 'xxxxx', 'repo'],
    ['dec_repo0001', 'xxxxx', 'repo'],
  ]);

  expect(decisions[1]?.summary.recordedAt).toBe('2026-01-01T00:00:01.000Z');
});
