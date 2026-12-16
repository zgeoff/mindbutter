import { expect, test } from 'bun:test';
import { buildMockCandidate } from './build-mock-candidate.ts';

test('it builds a candidate of version 1 with the given phrases', () => {
  expect(buildMockCandidate('dec_1', ['release notes'])).toStrictEqual({
    decisionID: 'dec_1',
    version: 1,
    recordedAt: expect.any(String),
    triggers: ['release notes'],
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockCandidate('dec_1', [], { version: 3 }).version).toBe(3);
});
