import { expect, test } from 'bun:test';
import { findExcerpt } from './find-excerpt.ts';

test('it cuts 200 characters around the phrase', () => {
  const text = `${'a '.repeat(150)}changelog entry${' b'.repeat(150)}`;
  const excerpt = findExcerpt([text], 'changelog entry');

  expect(excerpt).toHaveLength(200);
  expect(excerpt).toContain('changelog entry');
});

test('it keeps a short text whole', () => {
  expect(findExcerpt(['Add a Changelog Entry now.'], 'changelog entry')).toBe(
    'Add a Changelog Entry now.',
  );
});

test('it finds a phrase across punctuation and line breaks', () => {
  expect(findExcerpt(['the changelog,\nentry is due'], 'changelog entry')).toBe(
    'the changelog, entry is due',
  );
});

test('it finds a phrase that matched by stem from the first letters of its words', () => {
  expect(findExcerpt(['Write the changelog entries today'], 'changelog entry')).toBe(
    'Write the changelog entries today',
  );
});

test('it reads the first text that holds the phrase', () => {
  expect(findExcerpt(['nothing', 'the release notes', 'more release notes'], 'release notes')).toBe(
    'the release notes',
  );
});

test.each([
  ['no text holds the phrase', ['nothing here'], 'release notes'],
  ['there are no texts', [], 'release notes'],
  ['the phrase has no words', ['anything'], '---'],
])('it gives null when %s', (_name, texts, phrase) => {
  expect(findExcerpt(texts, phrase)).toBeNull();
});

test('it reads a phrase with a regular expression character as plain text', () => {
  expect(findExcerpt(['use c++ here'], 'c++')).toBe('use c++ here');
});

test('it finds a phrase whose words carry accents the matcher takes off', () => {
  expect(findExcerpt(['the résumé review is due'], 'resume review')).toBe(
    'the résumé review is due',
  );
});

test('it finds the whole-word phrase in a later text before a longer word in an earlier one', () => {
  expect(findExcerpt(['a blue doorway', 'paint the blue door'], 'blue door')).toBe(
    'paint the blue door',
  );
});
