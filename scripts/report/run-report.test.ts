import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runReport } from './run-report.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';

async function setupTest() {
  const directory = await mkdtemp(join(tmpdir(), 'mindbutter-report-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  const session = join(directory, 'session-1');

  await mkdir(join(session, 'log'), { recursive: true });

  return {
    directory,
    log: join(session, 'log'),
    transcript: join(session, 't.jsonl'),
  };
}

test('it reports the cost of carrying a list on a line of its own, from the transcript', async () => {
  const ctx = await setupTest();

  const start = {
    schemaVersion: 1,
    type: 'start',
    runID: 'run-1',
    at: '2026-03-01T10:00:00.000Z',
    trigger: 'auto',
    transcriptPath: ctx.transcript,
  };

  const result = buildResultRecord({ listCharacters: 4000 });

  await writeFile(join(ctx.log, 'run-1-start.json'), JSON.stringify(start));
  await writeFile(join(ctx.log, 'run-1-result.json'), JSON.stringify(result));
  await writeFile(join(ctx.log, 'run-2-start.json'), 'not json');

  await writeFile(
    ctx.transcript,
    `${JSON.stringify({
      type: 'assistant',
      timestamp: '2026-03-01T10:01:00.000Z',
      message: { id: 'msg-1', model: 'claude-sonnet-5-6' },
    })}\n`,
  );

  const output = await runReport([], ctx.directory);

  expect(JSON.parse(output.text)).toMatchObject({
    costs: [{ job: 'carried-list', calls: 1, cacheReadTokens: 1000, usd: 0.0001 }],
    totalUsd: 0.0001,
    unreadableCount: 1,
    transcriptsUnread: [],
  });
});

test('it counts a row whose cost is known only in part', async () => {
  const ctx = await setupTest();

  const result = buildResultRecord({
    modelCalls: [
      {
        job: 'relevance',
        model: 'typesafe/jev-1.16',
        requests: 3,
        failedRequests: 1,
        usd: 0.25,
        unpricedRequests: 1,
        durationMs: 1,
        isAnswered: true,
        reason: null,
      },
    ],
  });

  await writeFile(join(ctx.log, 'run-1-result.json'), JSON.stringify(result));

  const output = await runReport([], ctx.directory);

  expect(JSON.parse(output.text)).toMatchObject({
    costs: [{ job: 'relevance', usd: 0.25, unpricedCalls: 1 }],
    totalUsd: 0.25,
    unpricedRows: 1,
  });
});

test('it shows a start with no result as unfinished, with a transcript it cannot read', async () => {
  const ctx = await setupTest();

  await writeFile(
    join(ctx.log, 'run-1-start.json'),
    `${JSON.stringify({
      schemaVersion: 1,
      type: 'start',
      runID: 'run-1',
      at: '2026-03-01T10:00:00.000Z',
      trigger: 'manual',
      transcriptPath: ctx.transcript,
    })}\n`,
  );

  const output = await runReport([], ctx.directory);

  expect(JSON.parse(output.text)).toMatchObject({
    unfinished: [{ sessionID: 'session-1', runID: 'run-1', trigger: 'manual' }],
    transcriptsUnread: ['session-1'],
  });
});

test('it prints everything the log holds of a session', async () => {
  const ctx = await setupTest();

  const result = buildResultRecord({ typed: 3 });

  await writeFile(join(ctx.log, 'run-1-result.json'), JSON.stringify(result));

  const output = await runReport(['--session', 'session-1'], ctx.directory);

  expect(JSON.parse(output.text)).toMatchObject({ compactions: [{ runID: 'run-1', result }] });
});

test('it prints whether the agent had a message as a table', async () => {
  const ctx = await setupTest();

  const result = buildResultRecord({ returnedIDs: ['u1'] });

  await writeFile(join(ctx.log, 'run-1-result.json'), JSON.stringify(result));

  const output = await runReport(['--message', 'u1', '--human'], ctx.directory);

  expect(output.text).toContain('session-1  run-1  2026-03-01T10:00:05.000Z  auto     true');
});

test('it refuses arguments it does not take', async () => {
  const ctx = await setupTest();
  const output = await runReport(['--week'], ctx.directory);

  expect(output.exitCode).toBe(2);
});
