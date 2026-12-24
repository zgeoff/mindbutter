import { expect, test } from 'bun:test';
import { formatCount } from './format-count.ts';

test.each([
  [1, '1 message'],
  [2, '2 messages'],
])('it names %i as %s', (count, expected) => {
  expect(formatCount(count)).toBe(expected);
});
