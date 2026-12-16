import { expect, test } from 'bun:test';
import { buildMockLoggedMatch } from './build-mock-logged-match.ts';

test('it builds a default match that was pushed', () => {
  expect(buildMockLoggedMatch()).toStrictEqual({
    decisionID: 'dec_1',
    version: 1,
    phrase: 'changelog entry',
    outcome: 'pushed',
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockLoggedMatch({ outcome: 'over-cap' }).outcome).toBe('over-cap');
});
