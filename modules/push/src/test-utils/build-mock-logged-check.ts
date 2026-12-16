import type { LoggedCheck } from '../types.ts';

export function buildMockLoggedCheck(overrides: Partial<LoggedCheck> = {}): LoggedCheck {
  return {
    checkID: 'chk_mock0001',
    atMs: 1_780_000_000_000,
    sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    cwd: '/home/ada/src/kite',
    moment: 'tool',
    source: { transcriptPath: '/home/ada/.claude/projects/kite/6c1e0b9a.jsonl', from: 0, to: 120 },
    promptAt: null,
    matches: [],
    ...overrides,
  };
}
