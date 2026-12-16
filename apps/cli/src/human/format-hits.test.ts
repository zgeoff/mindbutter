import { expect, test } from 'bun:test';
import { formatHits } from './format-hits.ts';

test('it marks a hit that does not hold here', () => {
  const text = formatHits([
    {
      decisionID: 'dec_a',
      title: 'First',
      holds: 'repo',
      state: 'current',
      version: 1,
      holdsHere: false,
    },
  ]);

  expect(text).toBe('dec_a [repo] First (current) (not here)');
});

test('it says when nothing matches', () => {
  expect(formatHits([])).toBe('No decisions match.');
});
