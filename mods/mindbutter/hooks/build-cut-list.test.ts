import { expect, test } from 'bun:test';
import { buildCutList } from './build-cut-list.ts';
import { CUT_HEADING, MAX_LIST_CHARACTERS } from './constants.ts';

test('it puts what it kept back in time order and says why it left out each other message', () => {
  const entries = [
    { id: 'changed', text: '- keep the blue gate' },
    { id: 'low', text: 'x'.repeat(30_000) },
    { id: 'flagged', text: 'x'.repeat(30_001) },
    { id: 'unscored', text: 'x'.repeat(30_002) },
    { id: 'huge', text: 'x'.repeat(80_000) },
    { id: 'high', text: 'x'.repeat(38_000) },
    { id: 'last', text: 'x'.repeat(38_000) },
  ];

  const list = buildCutList(entries, {
    changedIDs: new Set(['changed', 'huge']),
    scores: { low: 0.1, high: 0.9 },
    heldBackIDs: new Set(['flagged']),
  });

  expect({
    start: list.text.startsWith(`${CUT_HEADING}\n\n- keep the blue gate\nx`),
    returnedBy: list.returnedBy,
    leftOut: list.leftOut,
  }).toStrictEqual({
    start: true,
    returnedBy: [
      { id: 'changed', step: 'change-of-mind' },
      { id: 'high', step: 'scored' },
      { id: 'last', step: 'newest' },
    ],
    leftOut: [
      { id: 'low', step: 'scored' },
      { id: 'flagged', step: 'secret-scan' },
      { id: 'unscored', step: 'newest' },
      { id: 'huge', step: 'change-of-mind' },
    ],
  });
});

test.each([
  [0, 1, MAX_LIST_CHARACTERS],
  [1, 0, CUT_HEADING.length + 2],
])('it holds the limit with the heading, %i characters over it', (over, returned, length) => {
  const text = 'x'.repeat(MAX_LIST_CHARACTERS - CUT_HEADING.length - 2 + over);

  const list = buildCutList([{ id: 'u1', text }], {
    changedIDs: new Set(),
    scores: {},
    heldBackIDs: new Set(),
  });

  expect([list.returnedBy.length, list.text.length]).toStrictEqual([returned, length]);
});
