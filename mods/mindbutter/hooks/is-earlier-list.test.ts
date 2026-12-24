import { expect, test } from 'bun:test';
import { CUT_HEADING, WHOLE_HEADING } from './constants.ts';
import { isEarlierList } from './is-earlier-list.ts';

test.each([
  [`<system-reminder>\n${WHOLE_HEADING}\n\n- a`, true],
  [`<system-reminder>\n${CUT_HEADING}\n\n- a`, true],
  [WHOLE_HEADING, false],
  ['<system-reminder>\nAnother reminder.', false],
])('#isEarlierList knows a list of this mod', (text, expected) => {
  expect(isEarlierList({ role: 'user', text, toolUses: [] })).toBe(expected);
});
