import { expect, test } from 'bun:test';
import { isLogRecord } from './is-log-record.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';

test('it takes a start record', () => {
  expect(
    isLogRecord({
      schemaVersion: 1,
      type: 'start',
      runID: 'run-1',
      at: '2026-03-01T10:00:00.000Z',
      trigger: 'auto',
      transcriptPath: null,
    }),
  ).toBeTrue();
});

test.each([
  ['another schema version', { schemaVersion: 2 }],
  ['no run ID', { runID: undefined }],
  ['another type', { type: 'other' }],
  ['a count that is no number', { typed: '3' }],
  ['a left out entry with no ID', { leftOut: [{}] }],
  ['a model call with no token counts', { modelCalls: [{ model: 'sonnet' }] }],
])('it refuses a record with %s', (_name, fields) => {
  expect(isLogRecord({ ...buildResultRecord(), ...fields })).toBeFalse();
});
