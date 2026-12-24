import { expect, test } from 'bun:test';
import { collectContentTexts } from './collect-content-texts.ts';

test.each([
  ['a string', 'hello', ['hello']],
  ['text blocks among others', [{ type: 'text', text: 'a' }, { type: 'image' }], ['a']],
  ['neither', 7, []],
])('#collectContentTexts reads %s', (_name, content, expected) => {
  expect(collectContentTexts(content)).toStrictEqual(expected);
});
