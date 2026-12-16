import type { StoredVersion } from '../types.ts';

export function buildMockStoredVersion(overrides: Partial<StoredVersion> = {}): StoredVersion {
  return {
    decisionID: 'dec_mock0001',
    version: 1,
    change: { kind: 'recorded' },
    title: 'Release notes name each change a user can see',
    decision: 'Every release note lists each change a user can see, in plain words.',
    why: 'Users read the notes to decide whether to upgrade.',
    rejected: [
      { option: 'generate notes from commit subjects', why: 'subjects are for maintainers' },
    ],
    holds: 'repo',
    replaces: [],
    triggers: ['release notes'],
    ownerWords: 'go with the second option for release notes',
    writer: {
      cwd: '/home/ada/src/kite',
      sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
      agent: 'claude-code',
      writtenAt: '2026-12-01T09:30:00.000Z',
    },
    where: {
      repo: 'github.com/acme/kite',
      branch: 'main',
      sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    },
    ...overrides,
  };
}
