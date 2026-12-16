import { expect, test } from 'bun:test';
import { formatSummaries } from './format-summaries.ts';

test('it writes one line for each decision', () => {
  const text = formatSummaries([
    { decisionID: 'dec_a', title: 'First', holds: 'repo', state: 'current', version: 2 },
    { decisionID: 'dec_b', title: 'Second', holds: 'everywhere', state: 'replaced', version: 1 },
  ]);

  expect(text).toBe('dec_a [repo] First (current, v2)\ndec_b [everywhere] Second (replaced, v1)');
});

test('it says when there are no decisions', () => {
  expect(formatSummaries([])).toBe('No decisions.');
});
