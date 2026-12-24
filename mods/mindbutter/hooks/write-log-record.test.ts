import { expect, test } from 'bun:test';
import { buildFileAPI } from './test-utils/build-file-api.ts';
import { writeLogRecord } from './write-log-record.ts';

test('it appends a record as a line of its own after a line a crash cut off', async () => {
  const files = new Map([['/log.jsonl', new TextEncoder().encode('{"cut":')]]);

  await writeLogRecord(buildFileAPI(files), '/log.jsonl', {
    schemaVersion: 1,
    type: 'start',
    runID: 'run-1',
    at: '2026-01-02T03:04:05.000Z',
    trigger: 'auto',
    transcriptPath: null,
  });

  expect(new TextDecoder().decode(files.get('/log.jsonl'))).toBe(
    '{"cut":\n{"schemaVersion":1,"type":"start","runID":"run-1","at":"2026-01-02T03:04:05.000Z","trigger":"auto","transcriptPath":null}\n',
  );
});
