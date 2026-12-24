import { expect, test } from 'bun:test';
import { sliceHead } from './slice-head.ts';

test.each([
  ['abcd', 2, 'ab'],
  ['a🌱b', 2, 'a'],
  ['a🌱b', 3, 'a🌱'],
])('#sliceHead takes the start of %s', (text, count, expected) => {
  expect(sliceHead(text, count)).toBe(expected);
});
