import { expect, test } from 'bun:test';
import { collectCarryCosts } from './collect-carry-costs.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';
import { buildRun } from './test-utils/build-run.ts';

test('it charges each request after a compaction with its list, until the next one', () => {
  const runs = [
    buildRun({
      result: buildResultRecord({ at: '2026-03-01T10:00:00.000Z', listCharacters: 4000 }),
    }),

    // a precompute installs nothing, so the first list is still carried past it
    buildRun({
      runID: 'run-2',
      trigger: 'precompute',
      result: buildResultRecord({ at: '2026-03-01T10:30:00.000Z' }),
    }),
    buildRun({ runID: 'run-3', startedAt: '2026-03-01T11:00:00.000Z', result: null }),
  ];

  const requests = [
    '2026-03-01T09:00:00.000Z',
    '2026-03-01T10:10:00.000Z',
    '2026-03-01T10:40:00.000Z',
    '2026-03-01T11:10:00.000Z',
  ].map((at) => ({ model: 'claude-sonnet-5-6', atMs: Date.parse(at), promptTokens: 0 }));

  expect(collectCarryCosts('session-1', runs, requests)).toStrictEqual([
    {
      sessionID: 'session-1',
      model: 'claude-sonnet-5-6',
      job: 'carried-list',
      calls: 2,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 2000,
      cacheWriteTokens: 0,
      usd: 0.0002,
      unpricedCalls: 0,
    },
  ]);
});

test('it charges no list on a request made while the next compaction runs', () => {
  const runs = [
    buildRun({
      startedAt: '2026-03-01T09:59:00.000Z',
      result: buildResultRecord({ at: '2026-03-01T10:00:00.000Z', listCharacters: 4000 }),
    }),
    buildRun({
      runID: 'run-2',
      startedAt: '2026-03-01T11:00:00.000Z',
      result: buildResultRecord({ at: '2026-03-01T11:02:00.000Z' }),
    }),
  ];

  const requests = [
    { model: 'claude-sonnet-5-6', atMs: Date.parse('2026-03-01T11:01:00.000Z'), promptTokens: 0 },
  ];

  expect(collectCarryCosts('session-1', runs, requests)).toStrictEqual([]);
});
