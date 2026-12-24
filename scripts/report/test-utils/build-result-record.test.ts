import { expect, test } from 'bun:test';
import { isLogRecord } from '../is-log-record.ts';
import { buildResultRecord } from './build-result-record.ts';

test('it builds a result record the report reads', () => {
  expect(isLogRecord(buildResultRecord())).toBeTrue();
});
