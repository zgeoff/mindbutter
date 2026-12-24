import { expect, test } from 'bun:test';
import { sliceTail } from './slice-tail.ts';

test.each([
  ['abcd', 2, 'cd'],
  ['a🌱b', 2, 'b'],
  ['a🌱b', 3, '🌱b'],
])('#sliceTail takes the end of %s', (text, count, expected) => {
  expect(sliceTail(text, count)).toBe(expected);
});
