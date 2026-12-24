import { expect, test } from 'bun:test';
import { buildList } from './build-list.ts';
import { CUT_HEADING, MAX_LIST_CHARACTERS, WHOLE_HEADING } from './constants.ts';

test('it lists each message oldest first, indents its line breaks and adds its line', () => {
  const list = buildList(
    [
      { id: 'u1', text: 'weed the beds\n\n- front first', agentRowsBefore: 0 },
      { id: 'u2', text: 'yes', agentRowsBefore: 0 },
    ],
    { u1: null, u2: 'Agreed to mulch.' },
  );

  expect(list).toStrictEqual({
    text: `${WHOLE_HEADING}\n\n- weed the beds\n  - front first\n- yes [Agreed to mulch.]`,
    list: 'whole',
    returnedIDs: ['u1', 'u2'],
    leftOutIDs: [],
  });
});

test('it keeps the first and last 1000 characters of a long message', () => {
  const text = `${'a'.repeat(1000)}middle${'b'.repeat(1000)}`;
  const list = buildList([{ id: 'u1', text, agentRowsBefore: 0 }], {});

  expect(list.text).toEndWith(`- ${'a'.repeat(1000)} […] ${'b'.repeat(1000)}`);
});

test('it keeps the newest messages that fit under the limit', () => {
  const messages = Array.from({ length: 50 }, (_, index) => ({
    id: `u${index}`,
    text: `${index} `.padEnd(1998, 'x'),
    agentRowsBefore: 0,
  }));

  const list = buildList(messages, {});

  // each entry is 2001 characters with its line break, so 39 fit beside the heading
  expect({
    heading: list.text.startsWith(`${CUT_HEADING}\n\n- 11 `),
    fits: list.text.length <= MAX_LIST_CHARACTERS,
    cut: list.list,
    returned: list.returnedIDs,
    leftOut: list.leftOutIDs,
  }).toStrictEqual({
    heading: true,
    fits: true,
    cut: 'cut',
    returned: messages.slice(11).map((message) => message.id),
    leftOut: messages.slice(0, 11).map((message) => message.id),
  });
});
