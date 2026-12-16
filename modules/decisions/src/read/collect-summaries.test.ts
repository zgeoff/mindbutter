import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '../test-utils/build-mock-latest-version.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { collectSummaries } from './collect-summaries.ts';

test('it keeps only current decisions by default', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_a' }),
    buildMockLatestVersion({ decisionID: 'dec_b', change: { kind: 'retracted', reason: 'x' } }),
  ];

  const result = collectSummaries(latest, { place: null });

  expect(result.map((entry) => entry.summary.decisionID)).toStrictEqual(['dec_a']);
});

test('it lists every state a caller asks for', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_a' }),
    buildMockLatestVersion({ decisionID: 'dec_b', change: { kind: 'retracted', reason: 'x' } }),
  ];

  const result = collectSummaries(latest, { place: null, states: ['current', 'retracted'] });

  expect(result.map((entry) => entry.summary.state)).toStrictEqual(['current', 'retracted']);
});

test('it drops a decision that does not hold at the place', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_a', holds: 'repo' }),
    buildMockLatestVersion({
      decisionID: 'dec_b',
      holds: 'repo',
      where: buildMockWhere({ repo: 'github.com/acme/other' }),
    }),
  ];

  const result = collectSummaries(latest, {
    place: { repo: 'github.com/acme/kite', branch: 'retry-queue', sessionID: 's1' },
  });

  expect(result.map((entry) => entry.summary.decisionID)).toStrictEqual(['dec_a']);
});

test('it filters by the stored rung when no place is given', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_a', holds: 'repo' }),
    buildMockLatestVersion({ decisionID: 'dec_b', holds: 'everywhere' }),
  ];

  const result = collectSummaries(latest, { place: null, holds: 'everywhere' });

  expect(result.map((entry) => entry.summary.decisionID)).toStrictEqual(['dec_b']);
});

test('it keeps only decisions recorded at or after since, oldest first', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_b', recordedAt: '2026-12-03T00:00:00.000Z' }),
    buildMockLatestVersion({ decisionID: 'dec_a', recordedAt: '2026-12-02T00:00:00.000Z' }),
    buildMockLatestVersion({ decisionID: 'dec_c', recordedAt: '2026-12-01T00:00:00.000Z' }),
  ];

  const result = collectSummaries(latest, { place: null, since: '2026-12-02T00:00:00.000Z' });

  expect(result.map((entry) => entry.summary.decisionID)).toStrictEqual(['dec_a', 'dec_b']);
});

test('it keeps a decision recorded at the instant of a since written without milliseconds', () => {
  const latest = [
    buildMockLatestVersion({ decisionID: 'dec_a', recordedAt: '2026-03-04T00:00:00.000Z' }),
  ];

  const result = collectSummaries(latest, { place: null, since: '2026-03-04T00:00:00Z' });

  expect(result.map((entry) => entry.summary.decisionID)).toStrictEqual(['dec_a']);
});
