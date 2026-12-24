import type { ScanBatch } from './collect-scan-batches.ts';
import { isRecord } from './is-record.ts';

// The messages that a scan's report flags, or null when any part of the report can't be read or
// placed, because then nothing says the other messages are clean.
export function collectFlaggedIDs(batch: ScanBatch, report: unknown): readonly string[] | null {
  if (!Array.isArray(report)) {
    return null;
  }

  const findings: readonly unknown[] = report;
  const flagged: string[] = [];

  for (const finding of findings) {
    const start = isRecord(finding) ? finding['StartLine'] : undefined;
    const end = isRecord(finding) ? finding['EndLine'] : undefined;

    if (typeof start !== 'number' || typeof end !== 'number') {
      return null;
    }

    // widened by a line each way, in case a match that starts on a line break is counted a line off
    const held = batch.messages.filter(
      (message) => message.firstLine <= end + 1 && message.lastLine >= start - 1,
    );

    if (held.length === 0) {
      return null;
    }

    flagged.push(...held.map((message) => message.id));
  }

  return flagged;
}
