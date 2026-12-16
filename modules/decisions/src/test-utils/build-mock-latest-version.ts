import type { LatestVersion } from '../types.ts';
import { buildMockWhere } from './build-mock-where.ts';

export function buildMockLatestVersion(overrides: Partial<LatestVersion> = {}): LatestVersion {
  return {
    decisionID: 'dec_a',
    version: 1,
    change: { kind: 'recorded' },
    title: 'A title',
    holds: 'repo',
    replaces: [],
    triggers: [],
    ownerWords: 'words',
    writer: {
      cwd: '/home/ada/src/kite',
      sessionID: 's1',
      agent: 'claude-code',
      writtenAt: '2026-12-01T09:00:00.000Z',
    },
    where: buildMockWhere(),
    recordedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}
