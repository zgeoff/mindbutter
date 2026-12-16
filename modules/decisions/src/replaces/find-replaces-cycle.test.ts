import { expect, test } from 'bun:test';
import { findReplacesCycle } from './find-replaces-cycle.ts';

test('it finds no cycle in a chain', () => {
  const links = new Map([
    ['dec_a', ['dec_b']],
    ['dec_b', ['dec_c']],
    ['dec_c', []],
  ]);

  expect(findReplacesCycle(links, 'dec_a')).toBeNull();
});

test('it finds a decision that replaces itself', () => {
  expect(findReplacesCycle(new Map([['dec_a', ['dec_a']]]), 'dec_a')).toStrictEqual(['dec_a']);
});

test('it lists the IDs of a cycle in link order from the start', () => {
  const links = new Map([
    ['dec_a', ['dec_b']],
    ['dec_b', ['dec_c']],
    ['dec_c', ['dec_a']],
  ]);

  expect(findReplacesCycle(links, 'dec_a')).toStrictEqual(['dec_a', 'dec_b', 'dec_c']);
});

test('it skips a dead end to find the cycle', () => {
  const links = new Map([
    ['dec_a', ['dec_x', 'dec_b']],
    ['dec_x', []],
    ['dec_b', ['dec_a']],
  ]);

  expect(findReplacesCycle(links, 'dec_a')).toStrictEqual(['dec_a', 'dec_b']);
});

test('it ignores a cycle that does not pass through the start', () => {
  const links = new Map([
    ['dec_a', ['dec_b']],
    ['dec_b', ['dec_c']],
    ['dec_c', ['dec_b']],
  ]);

  expect(findReplacesCycle(links, 'dec_a')).toBeNull();
});
