import { expect, test } from 'bun:test';
import { parseLog } from './parse-log.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';

test('it counts each line it cannot read, with its line number', () => {
  const record = buildResultRecord();
  const text = `{"cut":\n${JSON.stringify(record)}\n{"schemaVersion":2}\n`;

  expect(parseLog('session-1', text)).toStrictEqual({
    sessionID: 'session-1',
    records: [record],
    unreadable: [
      { sessionID: 'session-1', line: 1 },
      { sessionID: 'session-1', line: 3 },
    ],
  });
});
