import { expect, test } from 'bun:test';
import { collectQueryWords } from './collect-query-words.ts';

test.each([
  ['white space', '  orchard \n gate ', ['orchard', 'gate']],
  ['a NUL inside a word', 'orch\u0000ard', ['orch', 'ard']],
  ['a NUL after a word', 'orchard\u0000', ['orchard']],
  ['another control character', 'orch\u0001ard\u007Fgate', ['orch', 'ard', 'gate']],
  ['a double quote inside a word, kept', 'say"hi', ['say"hi']],
  ['a word with no letter or digit, left out', 'a * b', ['a', 'b']],
  ['only control characters', '\u0000\u0001', []],
])('it splits a query at %s', (_label, query, expected) => {
  expect(collectQueryWords(query)).toStrictEqual(expected);
});
