import { expect, test } from 'bun:test';
import { parseJSON } from './parse-json.ts';

test.each([
  ['{"size":1}', { size: 1 }],
  ['{"size":', undefined],
])('#parseJSON reads %s', (text, expected) => {
  expect(parseJSON(text)).toStrictEqual(expected);
});
