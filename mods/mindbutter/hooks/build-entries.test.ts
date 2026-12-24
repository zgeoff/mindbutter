import { expect, test } from 'bun:test';
import { buildEntries } from './build-entries.ts';

test('it writes each message as an entry, with its line when it has one', () => {
  const entries = buildEntries(
    [
      { id: 'u1', text: 'weed the beds\nfront first', agentRowsBefore: 0 },
      { id: 'u2', text: 'yes', agentRowsBefore: 0 },
    ],
    { u1: null, u2: 'Agreed to mulch.' },
  );

  expect(entries).toStrictEqual([
    { id: 'u1', text: '- weed the beds\n  front first' },
    { id: 'u2', text: '- yes [Agreed to mulch.]' },
  ]);
});
