import { expect, test } from 'bun:test';
import { buildMockRetractInput } from './build-mock-retract-input.ts';

test('it builds a default retract input', () => {
  expect(buildMockRetractInput()).toStrictEqual({
    decisionID: expect.any(String),
    version: 1,
    reason: expect.any(String),
    cwd: expect.any(String),
    sessionID: expect.any(String),
    agent: expect.any(String),
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockRetractInput({ version: 2 }).version).toBe(2);
});
