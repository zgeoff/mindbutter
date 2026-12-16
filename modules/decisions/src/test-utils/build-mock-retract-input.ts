import type { RetractInput } from '../types.ts';

export function buildMockRetractInput(overrides: Partial<RetractInput> = {}): RetractInput {
  return {
    decisionID: 'dec_mock0001',
    version: 1,
    reason: 'An agent chose this; the owner never did.',
    cwd: '/home/ada/src/kite',
    sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    agent: 'claude-code',
    ...overrides,
  };
}
