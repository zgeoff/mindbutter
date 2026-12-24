import { expect, test } from 'bun:test';
import { buildFileAPI } from './test-utils/build-file-api.ts';
import { writeLogRecord } from './write-log-record.ts';

test('it keeps both records when two processes of one session write at once', async () => {
  const files = new Map<string, Uint8Array>();

  const start = {
    schemaVersion: 2,
    type: 'start',
    at: '2026-01-02T03:04:05.000Z',
    trigger: 'auto',
    transcriptPath: null,
  } as const;

  await Promise.all([
    writeLogRecord(buildFileAPI(files), '/session', { ...start, runID: 'run-1' }),
    writeLogRecord(buildFileAPI(files), '/session', { ...start, runID: 'run-2' }),
  ]);

  const written = [...files].map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]);

  expect(written).toStrictEqual([
    [
      '/session/log/run-1-start.json',
      '{"schemaVersion":2,"type":"start","at":"2026-01-02T03:04:05.000Z","trigger":"auto","transcriptPath":null,"runID":"run-1"}\n',
    ],
    [
      '/session/log/run-2-start.json',
      '{"schemaVersion":2,"type":"start","at":"2026-01-02T03:04:05.000Z","trigger":"auto","transcriptPath":null,"runID":"run-2"}\n',
    ],
  ]);
});
