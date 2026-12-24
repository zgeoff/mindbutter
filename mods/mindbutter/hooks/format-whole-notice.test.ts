import { expect, test } from 'bun:test';
import { formatWholeNotice } from './format-whole-notice.ts';

test.each([
  [1, 'Handed back your 1 message'],
  [41, 'Handed back all 41 messages'],
])('it says that %i came back', (count, expected) => {
  expect(formatWholeNotice(count)).toBe(expected);
});
