import { expect, test } from 'bun:test';
import { collectContentTexts } from './collect-content-texts.ts';

test.each([
  ['a string', 'hello', ['hello']],
  [
    'a list of text blocks',
    [
      { type: 'text', text: 'a' },
      { type: 'input_text', text: 'b' },
    ],
    ['a', 'b'],
  ],
  ['a list with a block that has no text', [{ type: 'image' }, { type: 'text', text: 'a' }], ['a']],
  ['a number', 4, []],
  ['null', null, []],
])('it reads %s', (_name, content, expected) => {
  expect(collectContentTexts(content)).toStrictEqual(expected);
});
