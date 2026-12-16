import { expect, test } from 'bun:test';
import { buildMockStoredVector } from '../test-utils/build-mock-stored-vector.ts';
import { collectVectorMatches } from './collect-vector-matches.ts';

test('it keeps a decision at or above the similarity floor and drops one below', () => {
  const query = buildMockStoredVector((index) => Math.sin(index + 1));
  const far = buildMockStoredVector((index) => (index % 2 === 0 ? -1 : 1));

  const matches = collectVectorMatches(
    [
      { decisionID: 'dec_a', version: 1, vectors: [query] },
      { decisionID: 'dec_b', version: 1, vectors: [far] },
    ],
    {
      query,
      versions: new Map([
        ['dec_a', 1],
        ['dec_b', 1],
      ]),
    },
  );

  expect(matches).toStrictEqual([{ decisionID: 'dec_a', chunk: 0 }]);
});

test('it scores a decision by its best chunk', () => {
  const query = buildMockStoredVector((index) => Math.sin(index + 1));
  const far = buildMockStoredVector((index) => (index % 2 === 0 ? -1 : 1));

  const matches = collectVectorMatches(
    [{ decisionID: 'dec_a', version: 1, vectors: [far, query] }],
    { query, versions: new Map([['dec_a', 1]]) },
  );

  expect(matches).toStrictEqual([{ decisionID: 'dec_a', chunk: 1 }]);
});

test('it ranks the more similar decision first', () => {
  const query = buildMockStoredVector((index) => Math.sin(index + 1));

  const half = buildMockStoredVector((index) => {
    if (index < 128) {
      return Math.sin(index + 1);
    }

    return index % 2 === 0 ? -1 : 1;
  });

  const matches = collectVectorMatches(
    [
      { decisionID: 'dec_b', version: 1, vectors: [half] },
      { decisionID: 'dec_a', version: 1, vectors: [query] },
    ],
    {
      query,
      versions: new Map([
        ['dec_a', 1],
        ['dec_b', 1],
      ]),
    },
  );

  expect(matches).toStrictEqual([
    { decisionID: 'dec_a', chunk: 0 },
    { decisionID: 'dec_b', chunk: 0 },
  ]);
});

test('it skips vectors that encode a version other than the latest, and decisions not asked for', () => {
  const query = buildMockStoredVector((index) => Math.sin(index + 1));

  const matches = collectVectorMatches(
    [
      { decisionID: 'dec_a', version: 1, vectors: [query] },
      { decisionID: 'dec_other', version: 1, vectors: [query] },
    ],
    { query, versions: new Map([['dec_a', 2]]) },
  );

  expect(matches).toStrictEqual([]);
});
