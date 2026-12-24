import { expect, test } from 'bun:test';
import { isScore } from './is-score.ts';

test.each([
  [0, true],
  [1, true],
  [-0.1, false],
  [1.1, false],
  [Number.NaN, false],
  ['0.5', false],
])('it judges %p as %p', (value, is) => {
  expect(isScore(value)).toBe(is);
});
