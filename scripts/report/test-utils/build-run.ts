import type { Run } from '../types.ts';
import { buildResultRecord } from './build-result-record.ts';

// A finished run of an automatic compaction that handed back nothing.
export function buildRun(overrides: Partial<Run> = {}): Run {
  return {
    sessionID: 'session-1',
    runID: 'run-1',
    startedAt: '2026-03-01T10:00:00.000Z',
    trigger: 'auto',
    transcriptPath: null,
    result: buildResultRecord(),
    ...overrides,
  };
}
