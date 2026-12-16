import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '@mindbutter/decisions/test-utils/build-mock-latest-version';
import { buildMockWhere } from '@mindbutter/decisions/test-utils/build-mock-where';
import { collectCandidates } from './collect-candidates.ts';

test('it keeps a current decision that holds at the place and has a trigger phrase', () => {
  const candidates = collectCandidates(
    [buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['release notes'] })],
    buildMockWhere(),
    [],
  );

  expect(candidates).toStrictEqual([
    {
      decisionID: 'dec_1',
      version: 1,
      recordedAt: expect.any(String),
      triggers: ['release notes'],
    },
  ]);
});

test('it leaves out a decision with no trigger phrase, unless it is asked for by ID', () => {
  const latest = [buildMockLatestVersion({ decisionID: 'dec_1', triggers: [] })];

  const ids = [
    collectCandidates(latest, buildMockWhere(), []),
    collectCandidates(latest, buildMockWhere(), ['dec_1']),
  ].map((candidates) => candidates.map((candidate) => candidate.decisionID));

  expect(ids).toStrictEqual([[], ['dec_1']]);
});

test('it leaves out a decision that holds in another repo', () => {
  const candidates = collectCandidates(
    [
      buildMockLatestVersion({
        where: { repo: 'github.com/acme/other', branch: null, sessionID: 'x' },
      }),
    ],
    buildMockWhere(),
    [],
  );

  expect(candidates).toStrictEqual([]);
});

test('it leaves out a retracted decision and a replaced one', () => {
  const candidates = collectCandidates(
    [
      buildMockLatestVersion({
        decisionID: 'dec_1',
        triggers: ['a'],
        change: { kind: 'retracted', reason: 'no' },
      }),
      buildMockLatestVersion({ decisionID: 'dec_2', triggers: ['a'] }),
      buildMockLatestVersion({ decisionID: 'dec_3', triggers: ['a'], replaces: ['dec_2'] }),
    ],
    buildMockWhere(),
    [],
  );

  expect(candidates.map((candidate) => candidate.decisionID)).toStrictEqual(['dec_3']);
});
