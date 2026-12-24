import { expect, test } from 'bun:test';
import { collectCallCosts } from './collect-call-costs.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';
import { buildRun } from './test-utils/build-run.ts';

test('it adds up the requests and dollars of the scores, and has no price once a cost is missing', () => {
  const call = {
    job: 'relevance',
    model: 'typesafe/jev-1.16',
    requests: 60,
    failedRequests: 1,
    usd: 0.25,
    durationMs: 1,
    isAnswered: true,
    reason: null,
  } as const;

  const priced = buildRun({ result: buildResultRecord({ modelCalls: [call, call] }) });

  const unpriced = buildRun({
    result: buildResultRecord({ modelCalls: [call, { ...call, usd: null }] }),
  });

  const rows = [priced, unpriced].flatMap((run) => collectCallCosts('session-1', [run]));

  expect(rows.map((row) => [row.job, row.calls, row.usd])).toStrictEqual([
    ['relevance', 120, 0.5],
    ['relevance', 120, null],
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
    },
  ]);
});
