import { expect, test } from 'bun:test';
import { collectRuns } from './collect-runs.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';

test('it joins a start and its result, and keeps a start with no result', () => {
  const start = {
    schemaVersion: 1,
    type: 'start',
    at: '2026-03-01T10:00:00.000Z',
    trigger: 'auto',
    transcriptPath: '/t',
  } as const;

  const result = buildResultRecord({ runID: 'run-1' });

  // the result comes first, as its file sorts before the start's
  const runs = collectRuns({
    sessionID: 'session-1',
    records: [
      result,
      { ...start, runID: 'run-1' },
      { ...start, runID: 'run-2', at: '2026-03-01T11:00:00.000Z' },
    ],
    unreadable: [],
  });

  expect(runs.map((run) => [run.runID, run.startedAt, run.result])).toStrictEqual([
    ['run-1', '2026-03-01T10:00:00.000Z', result],
    ['run-2', '2026-03-01T11:00:00.000Z', null],
  ]);
});
