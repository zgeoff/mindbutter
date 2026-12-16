import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from './build-mock-latest-version.ts';

test('it builds a default latest version', () => {
  expect(buildMockLatestVersion()).toStrictEqual({
    decisionID: expect.any(String),
    version: 1,
    change: { kind: 'recorded' },
    title: expect.any(String),
    holds: 'repo',
    replaces: [],
    triggers: [],
    ownerWords: expect.any(String),
    writer: {
      cwd: expect.any(String),
      sessionID: expect.any(String),
      agent: expect.any(String),
      writtenAt: expect.any(String),
    },
    where: { repo: expect.any(String), branch: expect.any(String), sessionID: expect.any(String) },
    recordedAt: expect.any(String),
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockLatestVersion({ version: 5 }).version).toBe(5);
});
