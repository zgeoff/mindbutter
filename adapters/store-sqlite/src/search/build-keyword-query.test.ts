import { expect, test } from 'bun:test';
import { buildKeywordQuery } from './build-keyword-query.ts';

test.each([
  ['one word', 'release', '"release"'],
  ['two words, joined with OR', 'release notes', '"release" OR "notes"'],
  ['a double quote inside a word, doubled', 'say"hi', '"say""hi"'],
  ['FTS5 keywords, quoted as plain words', 'NOT a NEAR b', '"NOT" OR "a" OR "NEAR" OR "b"'],
  ['a word with no letter or digit, left out', 'a * b', '"a" OR "b"'],
  ['extra white space, ignored', '  release \n notes ', '"release" OR "notes"'],
  ['non-ASCII letters, kept', 'café', '"café"'],
])('it builds the query for %s', (_label, text, expected) => {
  expect(buildKeywordQuery(text)).toBe(expected);
});

test.each([
  ['no text', ''],
  ['white space', ' \n '],
  ['no letter or digit', '"*( --'],
])('it builds no query for %s', (_label, text) => {
  expect(buildKeywordQuery(text)).toBeNull();
});

test('it leaves a NUL out of a word, because SQLite reads it as the end of the string', () => {
  expect(buildKeywordQuery('orchard\u0000 gate\u0000\u0000')).toBe('"orchard" OR "gate"');
});

test('it splits a word at a control character inside it', () => {
  expect(buildKeywordQuery('orch\u0000ard')).toBe('"orch" OR "ard"');
});

test('it builds no query for a word that is only a NUL', () => {
  expect(buildKeywordQuery('\u0000')).toBeNull();
});
