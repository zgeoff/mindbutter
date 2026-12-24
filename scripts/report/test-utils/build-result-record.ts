import type { ResultRecord } from '../../../mods/mindbutter/hooks/types.ts';

// A result record of an automatic compaction that handed back nothing.
export function buildResultRecord(overrides: Partial<ResultRecord> = {}): ResultRecord {
  return {
    schemaVersion: 2,
    type: 'result',
    runID: 'run-1',
    at: '2026-03-01T10:00:05.000Z',
    trigger: 'auto',
    outcome: 'compacted',
    list: 'whole',
    cut: null,
    typed: 0,
    returned: 0,
    returnedIDs: [],
    leftOut: [],
    listCharacters: 0,
    modelCalls: [],
    failures: [],
    durationMs: 5,
    ...overrides,
  };
}
