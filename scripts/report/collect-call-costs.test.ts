import { expect, test } from 'bun:test';
import { collectCallCosts } from './collect-call-costs.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';
import { buildRun } from './test-utils/build-run.ts';

test('it adds up the requests and dollars of the scores, and counts those with no cost', () => {
  const call = {
    job: 'relevance',
    model: 'typesafe/jev-1.16',
    requests: 60,
    failedRequests: 1,
    usd: 0.25,
    unpricedRequests: 0,
    durationMs: 1,
    isAnswered: true,
    reason: null,
  } as const;

  const priced = buildRun({ result: buildResultRecord({ modelCalls: [call, call] }) });

  const unpriced = buildRun({
    result: buildResultRecord({ modelCalls: [call, { ...call, usd: 0, unpricedRequests: 2 }] }),
  });

  const rows = [priced, unpriced].flatMap((run) => collectCallCosts('session-1', [run]));

  expect(rows.map((row) => [row.job, row.calls, row.usd, row.unpricedCalls])).toStrictEqual([
    ['relevance', 120, 0.5, 0],
    ['relevance', 120, 0.25, 2],
  ]);
});

test('it sums the calls of a session by model and job', () => {
  const call = {
    job: 'short-reply-lines',
    model: 'claude-sonnet-5-6',
    inputTokens: 500_000,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    durationMs: 1,
    isAnswered: true,
    reason: null,
  } as const;

  const run = buildRun({ result: buildResultRecord({ modelCalls: [call, call] }) });

  expect(collectCallCosts('session-1', [run])).toStrictEqual([
    {
      sessionID: 'session-1',
      model: 'claude-sonnet-5-6',
      job: 'short-reply-lines',
      calls: 2,
      inputTokens: 1_000_000,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      usd: 2,
      unpricedCalls: 0,
    },
  ]);
});
