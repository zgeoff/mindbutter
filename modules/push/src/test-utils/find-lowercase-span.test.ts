import { expect, test } from 'bun:test';
import { findLowercaseSpan } from './find-lowercase-span.ts';

test('it finds the phrase whatever its case, in the first text that holds it', () => {
  expect(findLowercaseSpan(['nothing', 'Paint the Blue Door'], 'blue door')).toStrictEqual({
    textIndex: 1,
    start: 10,
    end: 19,
  });
});

test.each([
  ['a longer word', ['the blue doorway'], 'blue door'],
  ['a phrase with no words', ['anything'], '---'],
])('it gives null for %s', (_name, texts, phrase) => {
  expect(findLowercaseSpan(texts, phrase)).toBeNull();
});
