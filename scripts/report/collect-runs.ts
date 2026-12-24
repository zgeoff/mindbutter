import type { ResultRecord } from '../../mods/mindbutter/hooks/types.ts';
import type { Run, SessionLog } from './types.ts';

// The compactions of a session, oldest first. A result whose start is missing still counts.
export function collectRuns(log: SessionLog): Run[] {
  const runs = new Map<string, Run>();

  for (const record of log.records) {
    const known = runs.get(record.runID);
    const result: ResultRecord | null = record.type === 'result' ? record : null;

    runs.set(record.runID, {
      sessionID: log.sessionID,
      runID: record.runID,
      startedAt: record.type === 'start' ? record.at : (known?.startedAt ?? record.at),
      trigger: record.trigger,
      transcriptPath:
        record.type === 'start' ? record.transcriptPath : (known?.transcriptPath ?? null),
      result: result ?? known?.result ?? null,
    });
  }

  return [...runs.values()].toSorted((left, right) =>
    left.startedAt.localeCompare(right.startedAt),
  );
}
