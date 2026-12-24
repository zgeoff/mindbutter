import { expect, test } from 'bun:test';
import { collectMessageHistory } from './collect-message-history.ts';
import { buildResultRecord } from './test-utils/build-result-record.ts';
import { buildRun } from './test-utils/build-run.ts';

test('it says of each compaction since the message whether the agent had it', () => {
  const runs = [
    buildRun({ runID: 'before', startedAt: '2026-03-01T08:00:00.000Z' }),
    buildRun({ runID: 'had', result: buildResultRecord({ returnedIDs: ['u1'] }) }),
    buildRun({
      runID: 'cut',
      result: buildResultRecord({ leftOut: [{ id: 'u1', step: 'limit' }] }),
    }),
    buildRun({
      runID: 'failed',
      result: buildResultRecord({ failures: [{ step: 'transcript', reason: 'ENOENT' }] }),
    }),
    buildRun({ runID: 'crashed', result: null }),
    buildRun({ runID: 'prepared', trigger: 'precompute' }),
    buildRun({ runID: 'skipped', result: buildResultRecord({ outcome: 'skipped' }) }),
  ];

  const history = collectMessageHistory('u1', runs, Date.parse('2026-03-01T09:00:00.000Z'));

  expect(history.map((entry) => [entry.runID, entry.had, entry.reason])).toStrictEqual([
    ['had', true, null],
    ['cut', false, 'limit'],
    ['failed', false, 'transcript'],
    ['crashed', null, 'unfinished'],
    ['prepared', null, 'precompute'],
    ['skipped', null, 'skipped'],
  ]);
});

test('it starts at the first compaction that names the message when its time is unknown', () => {
  const runs = [
    buildRun({ runID: 'before' }),
    buildRun({ runID: 'first', result: buildResultRecord({ returnedIDs: ['u1'] }) }),
  ];

  expect(collectMessageHistory('u1', runs, null).map((entry) => entry.runID)).toStrictEqual([
    'first',
  ]);
});

test('it says which step let the message into a cut list, and nothing for a version 1 log', () => {
  const cut = {
    changesOfMind: 0,
    newest: 0,
    scored: 1,
    heldBackBySecretScan: 0,
    isSavedChangesUsed: false,
    returnedBy: [{ id: 'u1', step: 'scored' }],
  } as const;

  const { cut: _cut, ...first } = buildResultRecord({ list: 'cut', returnedIDs: ['u1'] });

  const runs = [
    buildRun({ runID: 'first', result: { ...first, schemaVersion: 1 } }),
    buildRun({
      runID: 'second',
      result: buildResultRecord({ list: 'cut', returnedIDs: ['u1'], cut }),
    }),
  ];

  const history = collectMessageHistory('u1', runs, null);

  expect(history.map((entry) => [entry.runID, entry.had, entry.letInBy])).toStrictEqual([
    ['first', true, null],
    ['second', true, 'scored'],
  ]);
});

test('it lists nothing for a message no compaction names', () => {
  expect(collectMessageHistory('u1', [buildRun()], null)).toStrictEqual([]);
});

test('it lists a compaction that returned a message stamped after it started', () => {
  const runs = [
    buildRun({ runID: 'earlier', startedAt: '2026-03-01T08:00:00.000Z' }),
    buildRun({
      runID: 'named',
      startedAt: '2026-03-01T09:00:00.000Z',
      result: buildResultRecord({ returnedIDs: ['u1'] }),
    }),
  ];

  const history = collectMessageHistory('u1', runs, Date.parse('2026-03-01T09:00:01.000Z'));

  expect(history.map((entry) => [entry.runID, entry.had])).toStrictEqual([['named', true]]);
});
