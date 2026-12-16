import { expect, test } from 'bun:test';
import { buildMockCorrectInput } from './build-mock-correct-input.ts';

test('it builds a default correct input', () => {
  expect(buildMockCorrectInput()).toStrictEqual({
    decisionID: expect.any(String),
    version: 1,
    changes: { title: expect.any(String) },
    reason: expect.any(String),
    cwd: expect.any(String),
    sessionID: expect.any(String),
    agent: expect.any(String),
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockCorrectInput({ version: 4 }).version).toBe(4);
});
