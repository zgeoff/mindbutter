import { expect, test } from 'bun:test';
import { isLogRecord } from './is-log-record.ts';
import { buildModelCall } from './test-utils/build-model-call.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';

test('it takes a result record with a model call, a left out message and a failure', () => {
  const record = buildResultRecord({
    leftOut: [{ id: 'u1', step: 'limit' }],
    failures: [{ step: 'lines-model', reason: 'aborted' }],
    modelCalls: [buildModelCall()],
  });

  expect(isLogRecord(record)).toBeTrue();
});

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
  ['no list', { list: undefined }],
  ['no outcome', { outcome: undefined }],
  ['a returned ID that is no string', { returnedIDs: [1] }],
  ['a left out entry with no step', { leftOut: [{ id: 'u1' }] }],
  ['a failure with no reason', { failures: [{ step: 'insert' }] }],
  ['a model call with no job', { modelCalls: [{ ...buildModelCall(), job: undefined }] }],
  [
    'a model call with no answer flag',
    { modelCalls: [{ ...buildModelCall(), isAnswered: undefined }] },
  ],
  ['a count that is no number', { typed: '3' }],
  ['a left out entry with no ID', { leftOut: [{}] }],
  ['a model call with no token counts', { modelCalls: [{ model: 'sonnet' }] }],
])('it refuses a record with %s', (_name, fields) => {
  expect(isLogRecord({ ...buildResultRecord(), ...fields })).toBeFalse();
});
