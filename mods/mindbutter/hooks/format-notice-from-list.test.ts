import { expect, test } from 'bun:test';
import { CUT_HEADING, WHOLE_HEADING } from './constants.ts';
import { formatNoticeFromList } from './format-notice-from-list.ts';

test.each([
  [`${WHOLE_HEADING}\n\n- a\n  - b\n- c`, 'Handed back all 2 messages'],
  [`${CUT_HEADING}\n\n- a`, 'Handed back the newest 1 messages'],
  [`${WHOLE_HEADING}\n\n- a\u{2028}- b\u{2029}- c`, 'Handed back your 1 message'],
  ['- a message the user typed', null],
])('#formatNoticeFromList counts the entries of a list', (list, notice) => {
  expect(formatNoticeFromList(list)).toBe(notice);
});
