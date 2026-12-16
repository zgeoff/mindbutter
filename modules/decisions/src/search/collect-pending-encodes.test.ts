import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '../test-utils/build-mock-latest-version.ts';
import { collectPendingEncodes } from './collect-pending-encodes.ts';

test('it picks a decision with no vectors', () => {
  const pending = collectPendingEncodes([buildMockLatestVersion({ decisionID: 'dec_a' })], []);

  expect(pending).toStrictEqual(['dec_a']);
});

test('it picks a decision whose vectors encode an older version', () => {
  const pending = collectPendingEncodes(
    [buildMockLatestVersion({ decisionID: 'dec_a', version: 2 })],
    [{ decisionID: 'dec_a', version: 1, vectors: [new Int8Array(256)] }],
  );

  expect(pending).toStrictEqual(['dec_a']);
});

test('it leaves out a decision whose vectors encode its latest version', () => {
  const pending = collectPendingEncodes(
    [buildMockLatestVersion({ decisionID: 'dec_a', version: 2 })],
    [{ decisionID: 'dec_a', version: 2, vectors: [new Int8Array(256)] }],
  );

  expect(pending).toStrictEqual([]);
});

test('it lists the newest recorded decision first', () => {
  const pending = collectPendingEncodes(
    [
      buildMockLatestVersion({ decisionID: 'dec_old', recordedAt: '2026-01-01T00:00:00.000Z' }),
      buildMockLatestVersion({ decisionID: 'dec_new', recordedAt: '2026-06-01T00:00:00.000Z' }),
    ],
    [],
  );

  expect(pending).toStrictEqual(['dec_new', 'dec_old']);
});
