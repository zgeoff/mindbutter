import { expect, test } from 'bun:test';
import { MAX_LIST_CHARACTERS, WHOLE_HEADING } from './constants.ts';
import { findWholeList } from './find-whole-list.ts';

test('it lists every entry in order', () => {
  const list = findWholeList([
    { id: 'u1', text: '- weed the beds' },
    { id: 'u2', text: '- mulch' },
  ]);

  expect(list).toBe(`${WHOLE_HEADING}\n\n- weed the beds\n- mulch`);
});

test.each([
  [0, MAX_LIST_CHARACTERS],
  [1, undefined],
])('it counts the heading towards the limit, %i characters over it', (over, length) => {
  const text = 'x'.repeat(MAX_LIST_CHARACTERS - WHOLE_HEADING.length - 2 + over);

  expect(findWholeList([{ id: 'u1', text }])?.length).toBe(length);
});
