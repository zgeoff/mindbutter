import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import type { LoggedRecord } from './types.ts';

// Checks every field the report reads.
export function isLogRecord(value: unknown): value is LoggedRecord {
  if (!isRecord(value) || (value['schemaVersion'] !== 1 && value['schemaVersion'] !== 2)) {
    return false;
  }

  const hasNames = ['runID', 'at', 'trigger'].every((field) => typeof value[field] === 'string');

  if (!hasNames) {
    return false;
  }

  if (value['type'] === 'start') {
    return value['transcriptPath'] === null || typeof value['transcriptPath'] === 'string';
  }

  return (
    value['type'] === 'result' &&
    isResultBody(value) &&
    (value['schemaVersion'] === 1 || value['cut'] === null || isCutDetails(value['cut']))
  );
}

const RESULT_NUMBERS = ['typed', 'returned', 'listCharacters', 'durationMs'];

function isResultBody(value: Readonly<Record<string, unknown>>): boolean {
  const outcome = value['outcome'];
  const list = value['list'];
  const returnedIDs = value['returnedIDs'];
  const leftOut = value['leftOut'];
  const failures = value['failures'];
  const modelCalls = value['modelCalls'];

  return (
    (outcome === 'compacted' || outcome === 'skipped') &&
    (list === 'cut' || list === 'whole') &&
    RESULT_NUMBERS.every((field) => typeof value[field] === 'number') &&
    Array.isArray(returnedIDs) &&
    returnedIDs.every((id: unknown) => typeof id === 'string') &&
    isListOfStrings(leftOut, ['id', 'step']) &&
    isListOfStrings(failures, ['step', 'reason']) &&
    Array.isArray(modelCalls) &&
    modelCalls.every((call: unknown) => isModelCall(call))
  );
}

function isListOfStrings(value: unknown, fields: readonly string[]): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (entry: unknown) =>
        isRecord(entry) && fields.every((field) => typeof entry[field] === 'string'),
    )
  );
}

const TOKEN_FIELDS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'];

function isModelCall(call: unknown): boolean {
  return (
    isRecord(call) &&
    typeof call['job'] === 'string' &&
    typeof call['model'] === 'string' &&
    typeof call['isAnswered'] === 'boolean' &&
    (call['reason'] === null || typeof call['reason'] === 'string') &&
    typeof call['durationMs'] === 'number' &&
    (call['job'] === 'relevance'
      ? isRelevanceBill(call)
      : TOKEN_FIELDS.every((field) => typeof call[field] === 'number'))
  );
}

function isRelevanceBill(call: Readonly<Record<string, unknown>>): boolean {
  return (
    typeof call['requests'] === 'number' &&
    typeof call['failedRequests'] === 'number' &&
    typeof call['usd'] === 'number' &&
    typeof call['unpricedRequests'] === 'number'
  );
}

const CUT_NUMBERS = ['changesOfMind', 'newest', 'scored', 'heldBackBySecretScan'];

function isCutDetails(cut: unknown): boolean {
  return (
    isRecord(cut) &&
    CUT_NUMBERS.every((field) => typeof cut[field] === 'number') &&
    typeof cut['isSavedChangesUsed'] === 'boolean' &&
    isListOfStrings(cut['returnedBy'], ['id', 'step'])
  );
}
