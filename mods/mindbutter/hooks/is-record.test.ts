import { expect, test } from 'bun:test';
import { isRecord } from './is-record.ts';

test.each([
  [{}, true],
  [[], false],
  [null, false],
  ['a', false],
])('#isRecord takes %p as %p', (value, expected) => {
  expect(isRecord(value)).toBe(expected);
});
