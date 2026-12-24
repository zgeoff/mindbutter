import { expect, test } from 'bun:test';
import { formatNotice } from './format-notice.ts';

test.each([
  [41, 41, 'Handed back all 41 messages'],
  [212, 340, 'Handed back 212 of 340 messages'],
  [1027, 1540, 'Handed back 1,027 of 1,540 messages'],
])('it says it handed back %i of %i messages', (returned, typed, notice) => {
  expect(formatNotice({ returned, typed, noted: 0, failures: [] })).toBe(notice);
});

test.each([
  ['lines-model', 0, 'without the notes on short replies'],
  ['lines-read', 3, 'without some of the notes on short replies'],
  ['lines-write', 3, 'with the notes on short replies not saved'],
  ['changes-model', 0, 'without checking for changes of mind'],
  ['changes-read', 0, 'without checking for changes of mind'],
  ['changes-write', 0, 'with the changes of mind not saved'],
  ['scores-key', 0, 'without the scores'],
  ['scores-model', 0, 'without the scores'],
  ['scores-read', 0, 'without the scores'],
  ['scores-scan', 0, 'without the scores'],
  ['scores-write', 0, 'with the scores not saved'],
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

test.each(['changes-read', 'scores-read'] as const)(
  'it says nothing of a %s failure that left nothing out',
  (step) => {
    const notice = formatNotice({
      returned: 41,
      typed: 60,
      noted: 0,
      failures: [{ step, reason: 'unreadable-file' }],
    });

    expect(notice).toBe('Handed back 41 of 60 messages');
  },
);
