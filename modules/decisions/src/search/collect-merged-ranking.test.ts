import { expect, test } from 'bun:test';
import { collectMergedRanking } from './collect-merged-ranking.ts';

test.each([
  ['no ranking', [], []],
  ['one ranking', [['a', 'b']], ['a', 'b']],
  [
    'a decision both rankings hold, above one that only one holds',
    [
      ['a', 'b'],
      ['c', 'b'],
    ],
    ['b', 'a', 'c'],
  ],
  ['a tie, in the order of the earlier ranking', [['a'], ['b']], ['a', 'b']],
  [
    'a rank 1 in one ranking above a rank 2 in another',
    [
      ['a', 'b'],
      ['c', 'd'],
    ],
    ['a', 'c', 'b', 'd'],
  ],
])('it merges %s', (_label, rankings, expected) => {
  expect(collectMergedRanking(rankings)).toStrictEqual(expected);
});

test('it scores a decision at rank 1 of two rankings above one at rank 1 of one', () => {
  const merged = collectMergedRanking([
    ['x', 'y'],
    ['y', 'z'],
  ]);

  expect(merged).toStrictEqual(['y', 'x', 'z']);
});
