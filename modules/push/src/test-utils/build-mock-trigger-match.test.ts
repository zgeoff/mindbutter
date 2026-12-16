import { expect, test } from 'bun:test';
import { buildMockTriggerMatch } from './build-mock-trigger-match.ts';

test('it builds a default match on one phrase', () => {
  expect(buildMockTriggerMatch()).toStrictEqual({
    decisionID: expect.any(String),
    version: 1,
    title: expect.any(String),
    decision: expect.any(String),
    why: expect.any(String),
    recordedAt: expect.any(String),
    triggers: ['release notes'],
    phrases: ['release notes'],
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockTriggerMatch({ version: 4 }).version).toBe(4);
});
