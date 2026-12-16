import type { CorrectInput } from '../types.ts';

export function buildMockCorrectInput(overrides: Partial<CorrectInput> = {}): CorrectInput {
  return {
    decisionID: 'dec_mock0001',
    version: 1,
    changes: { title: 'Release notes list each change a user can see' },
    reason: 'The title said less than the decision.',
    cwd: '/home/ada/src/kite',
    sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    agent: 'claude-code',
    ...overrides,
  };
}
