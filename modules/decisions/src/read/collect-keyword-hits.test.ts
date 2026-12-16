import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '../test-utils/build-mock-latest-version.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { collectKeywordHits } from './collect-keyword-hits.ts';

test('it ranks the decision that matches more words first', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_a', title: 'Release notes list changes' }),
    buildMockLatestVersion({ decisionID: 'dec_b', title: 'Name each release' }),
  ];

  const hits = collectKeywordHits(latest, {
    query: 'release notes',
    place: buildMockWhere(),
    limit: 10,
  });

  expect(hits.map((hit) => hit.decisionID)).toStrictEqual(['dec_a', 'dec_b']);
});

test('it matches a trigger phrase', () => {
  const latest = [buildMockLatestVersion({ title: 'Plain', triggers: ['changelog entry'] })];

  const hits = collectKeywordHits(latest, {
    query: 'changelog',
    place: buildMockWhere(),
    limit: 10,
  });

  expect(hits).toHaveLength(1);
});

test('it returns no hit for a query that matches nothing', () => {
  const latest = [buildMockLatestVersion({ title: 'Release notes' })];
  const hits = collectKeywordHits(latest, { query: 'zebra', place: buildMockWhere(), limit: 10 });

  expect(hits).toStrictEqual([]);
});

test('it marks a hit that does not hold here', () => {
  const latest = [
    buildMockLatestVersion({
      title: 'Release notes',
      where: buildMockWhere({ repo: 'github.com/acme/other' }),
    }),
  ];

  const hits = collectKeywordHits(latest, { query: 'release', place: buildMockWhere(), limit: 10 });

  expect(hits.map((hit) => hit.holdsHere)).toStrictEqual([false]);
});

test('it cuts the hits at the limit', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_a', title: 'release one' }),
    buildMockLatestVersion({ decisionID: 'dec_b', title: 'release two' }),
  ];

  const hits = collectKeywordHits(latest, { query: 'release', place: buildMockWhere(), limit: 1 });

  expect(hits).toHaveLength(1);
});

test('it matches a word of the decision text', () => {
  const latest = [buildMockLatestVersion({ decisionID: 'dec_a', title: 'Color choice' })];

  const hits = collectKeywordHits(latest, {
    query: 'teal',
    place: buildMockWhere(),
    limit: 10,
    texts: new Map([['dec_a', 'Use teal in the footer']]),
  });

  expect(hits.map((hit) => hit.decisionID)).toStrictEqual(['dec_a']);
});
