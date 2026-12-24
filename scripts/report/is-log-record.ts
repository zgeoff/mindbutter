import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import type { LogRecord } from '../../mods/mindbutter/hooks/types.ts';

const RESULT_NUMBERS = ['typed', 'returned', 'listCharacters', 'durationMs'];
const TOKEN_FIELDS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'];

// Checks every field the report reads.
export function isLogRecord(value: unknown): value is LogRecord {
  if (!isRecord(value) || value['schemaVersion'] !== 1) {
    return false;
  }

  const hasNames = ['runID', 'at', 'trigger'].every((field) => typeof value[field] === 'string');

  if (!hasNames) {
    return false;
  }

  if (value['type'] === 'start') {
    return value['transcriptPath'] === null || typeof value['transcriptPath'] === 'string';
  }

  const modelCalls = value['modelCalls'];
  const returnedIDs = value['returnedIDs'];
  const leftOut = value['leftOut'];
  const failures = value['failures'];

  return (
    value['type'] === 'result' &&
    RESULT_NUMBERS.every((field) => typeof value[field] === 'number') &&
    Array.isArray(returnedIDs) &&
    Array.isArray(failures) &&
    Array.isArray(leftOut) &&
    leftOut.every((entry: unknown) => isRecord(entry) && typeof entry['id'] === 'string') &&
    Array.isArray(modelCalls) &&
    modelCalls.every(
      (call: unknown) =>
        isRecord(call) &&
        typeof call['model'] === 'string' &&
        TOKEN_FIELDS.every((field) => typeof call[field] === 'number'),
    )
  );
}
