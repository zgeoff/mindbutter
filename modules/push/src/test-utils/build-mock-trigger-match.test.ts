import { expect, test } from 'bun:test';
import { buildMockTriggerMatch } from './build-mock-trigger-match.ts';

test('it builds a default match on one phrase', () => {
  expect(buildMockTriggerMatch()).toStrictEqual({
    decisionID: expect.any(String),
    version: 1,
    recordedAt: expect.any(String),
    wordCounts: new Map([['release notes', 2]]),
    phrases: ['release notes'],
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockTriggerMatch({ version: 4 }).version).toBe(4);
});
