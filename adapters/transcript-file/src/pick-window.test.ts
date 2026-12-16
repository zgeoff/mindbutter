import { expect, test } from 'bun:test';
import { pickWindow } from './pick-window.ts';

test.each([
  [
    'a short stretch to the end',
    1000,
    { from: 100 },
    { readFrom: 100, end: 1000, needsAlignment: false, requiresNewlineEnd: true },
  ],
  [
    'a stretch of exactly the limit',
    70_000,
    { from: 4464 },
    { readFrom: 4464, end: 70_000, needsAlignment: false, requiresNewlineEnd: true },
  ],
  [
    'a stretch past the limit, which reads one byte early to find a line start, and no more than the limit',
    70_000,
    { from: 0 },
    { readFrom: 4464, end: 70_000, needsAlignment: true, requiresNewlineEnd: true },
  ],
  [
    'a from past the end of a file that shrank',
    1000,
    { from: 5000 },
    { readFrom: 0, end: 1000, needsAlignment: false, requiresNewlineEnd: true },
  ],
  [
    'a range inside the file, which needs no complete last line',
    1000,
    { from: 10, to: 500 },
    { readFrom: 10, end: 500, needsAlignment: false, requiresNewlineEnd: false },
  ],
  [
    'a range past the end of the file',
    1000,
    { from: 10, to: 5000 },
    { readFrom: 10, end: 1000, needsAlignment: false, requiresNewlineEnd: false },
  ],
  [
    'an empty file',
    0,
    { from: 0 },
    { readFrom: 0, end: 0, needsAlignment: false, requiresNewlineEnd: true },
  ],
  [
    'a cut that reaches the start of the file, with no byte before it',
    100,
    { from: 0 },
    { readFrom: 0, end: 100, needsAlignment: false, requiresNewlineEnd: true },
  ],
])('it plans %s', (_name, size, range, plan) => {
  expect(pickWindow(size, range, 65_536)).toStrictEqual(plan);
});

test('it reads the last bytes up to the limit of a longer stretch', () => {
  expect(pickWindow(100, { from: 0 }, 60)).toStrictEqual({
    readFrom: 40,
    end: 100,
    needsAlignment: true,
    requiresNewlineEnd: true,
  });
});

test('it never plans a read of more than the limit, the byte for the line start included', () => {
  const plan = pickWindow(1_000_000, { from: 0 }, 65_536);

  expect(plan.end - plan.readFrom).toBe(65_536);
});
