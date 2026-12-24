import { expect, test } from 'bun:test';
import { formatNotice } from './format-notice.ts';

test.each([
  [41, 41, 'Handed back all 41 messages'],
  [212, 340, 'Handed back 212 of 340 messages'],
])('it says it handed back %i of %i messages', (returned, typed, notice) => {
  expect(formatNotice({ returned, typed, noted: 0, failures: [] })).toBe(notice);
});

test.each([
  ['lines-model', 0, 'without the notes on short replies'],
  ['lines-read', 3, 'without some of the notes on short replies'],
  ['lines-write', 3, 'with the notes on short replies not saved'],
  ['log-write', 0, 'with this compaction missing from the log'],
] as const)('it says what failed for a %s failure', (step, noted, problem) => {
  const notice = formatNotice({
    returned: 41,
    typed: 41,
    noted,
    failures: [{ step, reason: 'aborted' }],
  });

  expect(notice).toBe(`Handed back all 41 messages, ${problem}`);
});
