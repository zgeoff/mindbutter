// The JSON of a record input for `--input`, with no folder and no session, which the CLI fills in.
export function buildRecordJSON(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    title: 'Release notes name each change a user can see',
    decision: 'Every release note lists each change a user can see.',
    why: 'Users read the notes to decide whether to upgrade.',
    rejected: [],
    holds: 'session',
    replaces: [],
    triggers: ['release notes'],
    ownerWords: 'go with the second option for release notes',
    agent: 'claude-code',
    ...overrides,
  });
}
