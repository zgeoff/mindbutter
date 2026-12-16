interface MockRecordInput {
  readonly title: string;
  readonly decision: string;
  readonly why: string;
  readonly rejected: { option: string; why: string }[];
  readonly holds: 'session' | 'branch' | 'repo' | 'everywhere';
  readonly replaces: string[];
  readonly triggers: string[];
  readonly ownerWords: string;
  readonly cwd: string;
  readonly sessionID: string;
  readonly agent: string;
}

// A record input for a decision that holds everywhere, written from a folder outside any repo.
export function buildMockRecordInput(overrides: Partial<MockRecordInput> = {}): MockRecordInput {
  return {
    title: 'Release notes name each change a user can see',
    decision: 'Every release note lists each change a user can see.',
    why: 'Users read the notes to decide whether to upgrade.',
    rejected: [],
    holds: 'everywhere',
    replaces: [],
    triggers: ['release notes'],
    ownerWords: 'go with the second option for release notes',
    cwd: '/tmp',
    sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    agent: 'claude-code',
    ...overrides,
  };
}
