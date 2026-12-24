import { expect, test } from 'bun:test';
import { pickEntries } from './pick-entries.ts';

function setupTest() {
  return {
    // every entry costs 10, its line break included
    buildTens: (count: number) =>
      Array.from({ length: count }, (_, index) => ({ id: `u${index}`, text: 'x'.repeat(9) })),
  };
}

test('it takes the changes of mind, then the newest for half of the rest, then the best scores', () => {
  const ctx = setupTest();

  const picked = pickEntries(
    ctx.buildTens(10),
    new Set(['u0', 'u2']),
    { u1: 0.2, u3: 0.9, u4: 0.5, u5: 0.4 },
    60,
  );

  expect([...picked]).toStrictEqual([
    ['u2', 'change-of-mind'],
    ['u0', 'change-of-mind'],
    ['u9', 'newest'],
    ['u8', 'newest'],
    ['u3', 'scored'],
    ['u4', 'scored'],
  ]);
});

test('it takes the newest changes of mind when they do not all fit', () => {
  const ctx = setupTest();
  const picked = pickEntries(ctx.buildTens(4), new Set(['u0', 'u1', 'u2']), {}, 20);

  expect([...picked.keys()]).toStrictEqual(['u2', 'u1']);
});

test('it takes the newer of two equal scores, and a message with no score after a score of 0', () => {
  const ctx = setupTest();
  const picked = pickEntries(ctx.buildTens(6), new Set(), { u0: 0, u1: 0.5, u2: 0.5 }, 80);

  expect([...picked]).toStrictEqual([
    ['u5', 'newest'],
    ['u4', 'newest'],
    ['u3', 'newest'],
    ['u2', 'newest'],
    ['u1', 'scored'],
    ['u0', 'scored'],
  ]);
});

test('it takes the newest by age when there are no scores', () => {
  const ctx = setupTest();
  const picked = pickEntries(ctx.buildTens(6), new Set(), {}, 40);

  expect([...picked]).toStrictEqual([
    ['u5', 'newest'],
    ['u4', 'newest'],
    ['u3', 'newest'],
    ['u2', 'newest'],
  ]);
});

test('it passes over an entry that does not fit and takes a shorter one after it', () => {
  const entries = [
    { id: 'short', text: 'x'.repeat(4) },
    { id: 'long', text: 'x'.repeat(50) },
    { id: 'last', text: 'x'.repeat(9) },
  ];

  expect([...pickEntries(entries, new Set(), { long: 0.9, short: 0.1 }, 20).keys()]).toStrictEqual([
    'last',
    'short',
  ]);
});
