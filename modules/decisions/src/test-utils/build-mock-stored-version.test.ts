import { expect, test } from 'bun:test';
import { buildMockStoredVersion } from './build-mock-stored-version.ts';

test('it builds a default stored version', () => {
  expect(buildMockStoredVersion()).toStrictEqual({
    decisionID: expect.any(String),
    version: 1,
    change: { kind: 'recorded' },
    title: expect.any(String),
    decision: expect.any(String),
    why: expect.any(String),
    rejected: [{ option: expect.any(String), why: expect.any(String) }],
    holds: 'repo',
    replaces: [],
    triggers: [expect.any(String)],
    ownerWords: expect.any(String),
    writer: {
      cwd: expect.any(String),
      sessionID: expect.any(String),
      agent: expect.any(String),
      writtenAt: expect.any(String),
    },
    where: { repo: expect.any(String), branch: expect.any(String), sessionID: expect.any(String) },
  });
});

test('it applies overrides on top of the defaults', () => {
  const version = buildMockStoredVersion({ decisionID: 'dec_other', version: 3 });

  expect([version.decisionID, version.version]).toStrictEqual(['dec_other', 3]);
});
