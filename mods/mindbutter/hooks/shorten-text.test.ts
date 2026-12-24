import { expect, test } from 'bun:test';
import { shortenText } from './shorten-text.ts';

test.each([
  ['abcd', 'abcd'],
  ['abcde', 'ab […] de'],
])('it shortens %s to %s for a limit of 4', (text, shortened) => {
  expect(shortenText(text, 4)).toBe(shortened);
});
