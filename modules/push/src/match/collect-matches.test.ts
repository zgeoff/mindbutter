import { expect, test } from 'bun:test';
import { buildMockCandidate } from '../test-utils/build-mock-candidate.ts';
import { collectMatches } from './collect-matches.ts';

test('it matches a phrase whose words stand next to each other in order in a text', () => {
  const matched = collectMatches(
    [buildMockCandidate('dec_1', ['changelog entry'])],
    [['write', 'a', 'changelog', 'entry', 'now']],
    new Map([
      ['changelog entry', ['changelog', 'entry']],
      ['release', ['release']],
      ['---', []],
    ]),
    new Set(),
  );

  expect(matched).toStrictEqual([{ decisionID: 'dec_1', phrases: ['changelog entry'] }]);
});

test.each([
  ['words in the other order', [['entry', 'changelog']]],
  ['a word between them', [['changelog', 'new', 'entry']]],
  ['the words in two texts', [['changelog'], ['entry']]],
  ['only the first word at the end', [['the', 'changelog']]],
])('it matches no phrase with %s', (_name, texts) => {
  const matched = collectMatches(
    [buildMockCandidate('dec_1', ['changelog entry'])],
    texts,
    new Map([
      ['changelog entry', ['changelog', 'entry']],
      ['release', ['release']],
      ['---', []],
    ]),
    new Set(),
  );

  expect(matched).toStrictEqual([]);
});

test('it finds a phrase that starts later after an earlier start that fails', () => {
  const matched = collectMatches(
    [buildMockCandidate('dec_1', ['changelog entry'])],
    [['changelog', 'changelog', 'entry']],
    new Map([
      ['changelog entry', ['changelog', 'entry']],
      ['release', ['release']],
      ['---', []],
    ]),
    new Set(),
  );

  expect(matched).toHaveLength(1);
});

test('it never matches a phrase with no words', () => {
  const matched = collectMatches(
    [buildMockCandidate('dec_1', ['---'])],
    [['anything']],
    new Map([
      ['changelog entry', ['changelog', 'entry']],
      ['release', ['release']],
      ['---', []],
    ]),
    new Set(),
  );

  expect(matched).toStrictEqual([]);
});

test('it lists each matched phrase once, in the order the decision lists them', () => {
  const matched = collectMatches(
    [buildMockCandidate('dec_1', ['release', 'changelog entry', 'release'])],
    [['changelog', 'entry', 'release']],
    new Map([
      ['changelog entry', ['changelog', 'entry']],
      ['release', ['release']],
      ['---', []],
    ]),
    new Set(),
  );

  expect(matched).toStrictEqual([{ decisionID: 'dec_1', phrases: ['release', 'changelog entry'] }]);
});

test('it keeps a decision asked for by ID with no phrases when nothing matched', () => {
  const matched = collectMatches(
    [buildMockCandidate('dec_1', ['release']), buildMockCandidate('dec_2', ['release'])],
    [['unrelated']],
    new Map([
      ['changelog entry', ['changelog', 'entry']],
      ['release', ['release']],
      ['---', []],
    ]),
    new Set(['dec_2']),
  );

  expect(matched).toStrictEqual([{ decisionID: 'dec_2', phrases: [] }]);
});
