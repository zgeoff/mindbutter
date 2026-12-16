export function buildMockRecordInput(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Release notes name each change a user can see',
    decision: 'Every release note lists each change a user can see.',
    why: 'Users read the notes to decide whether to upgrade.',
    rejected: [],
    holds: 'repo',
    replaces: [],
    triggers: ['release notes'],
    ownerWords: 'go with the second option for release notes',
    cwd: '/home/ada/src/kite',
    sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    agent: 'claude-code',
    ...overrides,
  };
}
