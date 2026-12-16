import { expect, test } from 'bun:test';
import { buildMockWhere } from './build-mock-where.ts';

test('it builds a default where', () => {
  expect(buildMockWhere()).toStrictEqual({
    repo: expect.any(String),
    branch: expect.any(String),
    sessionID: expect.any(String),
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockWhere({ branch: null }).branch).toBeNull();
});
