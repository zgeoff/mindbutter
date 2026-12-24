import { expect, test } from 'bun:test';
import { parseLog } from './parse-log.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';

test('it names each file it cannot read a record from', () => {
  const record = buildResultRecord();

  const files = [
    { name: 'cut.json', text: '{"cut":' },
    { name: 'whole.json', text: `${JSON.stringify(record)}\n` },
    { name: 'other.json', text: '{"schemaVersion":3}' },
    { name: 'locked.json', text: null },
  ];

  expect(parseLog('session-1', files)).toStrictEqual({
    sessionID: 'session-1',
    records: [record],
    unreadable: [
      { sessionID: 'session-1', file: 'cut.json' },
      { sessionID: 'session-1', file: 'other.json' },
      { sessionID: 'session-1', file: 'locked.json' },
    ],
  });
});
