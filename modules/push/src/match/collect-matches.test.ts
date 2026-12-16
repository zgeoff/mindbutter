import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '@mindbutter/decisions/test-utils/build-mock-latest-version';
import { buildMockWhere } from '@mindbutter/decisions/test-utils/build-mock-where';
import { buildTriggerLookup } from './build-trigger-lookup.ts';
import { collectMatches } from './collect-matches.ts';

test('it matches a phrase whose words stand next to each other in order in a text', () => {
  const lookup = buildTriggerLookup(
    [buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['changelog entry'] })],
    new Map([['changelog entry', ['changelog', 'entry']]]),
  );

  const matches = collectMatches(
    lookup,
    [['write', 'a', 'changelog', 'entry', 'now']],
    buildMockWhere(),
    [],
  );

  expect(matches).toStrictEqual([
    {
      decisionID: 'dec_1',
      version: 1,
      recordedAt: '2026-12-01T09:00:00.000Z',
      wordCounts: new Map([['changelog entry', 2]]),
      phrases: ['changelog entry'],
    },
  ]);
});

test.each([
  ['words in the other order', [['entry', 'changelog']]],
  ['a word between them', [['changelog', 'new', 'entry']]],
  ['the words in two texts', [['changelog'], ['entry']]],
  ['only the first word at the end', [['the', 'changelog']]],
])('it matches no phrase with %s', (_name, texts) => {
  const lookup = buildTriggerLookup(
    [buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['changelog entry'] })],
    new Map([['changelog entry', ['changelog', 'entry']]]),
  );

  expect(collectMatches(lookup, texts, buildMockWhere(), [])).toStrictEqual([]);
});

test('it finds a phrase that starts later after an earlier start that fails', () => {
  const lookup = buildTriggerLookup(
    [buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['changelog entry'] })],
    new Map([['changelog entry', ['changelog', 'entry']]]),
  );

  const matches = collectMatches(
    lookup,
    [['changelog', 'changelog', 'entry']],
    buildMockWhere(),
    [],
  );

  expect(matches.map((match) => match.decisionID)).toStrictEqual(['dec_1']);
});

test('it never matches a phrase with no words', () => {
  const lookup = buildTriggerLookup(
    [buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['---'] })],
    new Map([['---', []]]),
  );

  expect(collectMatches(lookup, [['anything']], buildMockWhere(), [])).toStrictEqual([]);
});

test('it lists each matched phrase once, in the order the decision lists them', () => {
  const lookup = buildTriggerLookup(
    [
      buildMockLatestVersion({
        decisionID: 'dec_1',
        triggers: ['release', 'changelog entry', 'release'],
      }),
    ],
    new Map([
      ['changelog entry', ['changelog', 'entry']],
      ['release', ['release']],
    ]),
  );

  const matches = collectMatches(lookup, [['changelog', 'entry', 'release']], buildMockWhere(), []);

  expect(matches.map((match) => match.phrases)).toStrictEqual([['release', 'changelog entry']]);
});

test('it matches every decision that lists the same phrase', () => {
  const lookup = buildTriggerLookup(
    [
      buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['blue door'] }),
      buildMockLatestVersion({ decisionID: 'dec_2', triggers: ['blue door'] }),
    ],
    new Map([['blue door', ['blue', 'door']]]),
  );

  const matches = collectMatches(lookup, [['the', 'blue', 'door']], buildMockWhere(), []);

  expect(matches.map((match) => match.decisionID)).toStrictEqual(['dec_1', 'dec_2']);
});

test('it keeps a decision asked for by ID with no phrases when nothing matched', () => {
  const lookup = buildTriggerLookup(
    [
      buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['release'] }),
      buildMockLatestVersion({ decisionID: 'dec_2', triggers: ['release'] }),
    ],
    new Map([['release', ['release']]]),
  );

  const matches = collectMatches(lookup, [['unrelated']], buildMockWhere(), ['dec_2']);

  expect(matches.map((match) => [match.decisionID, match.phrases])).toStrictEqual([['dec_2', []]]);
});

test('it leaves out a decision that holds in another repo', () => {
  const lookup = buildTriggerLookup(
    [
      buildMockLatestVersion({
        decisionID: 'dec_1',
        triggers: ['release'],
        where: { repo: 'github.com/acme/other', branch: null, sessionID: 'x' },
      }),
    ],
    new Map([['release', ['release']]]),
  );

  expect(collectMatches(lookup, [['release']], buildMockWhere(), ['dec_1'])).toStrictEqual([]);
});
