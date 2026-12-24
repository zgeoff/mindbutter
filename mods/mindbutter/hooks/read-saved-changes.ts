import { isRecord } from './is-record.ts';
import { readSavedJSON } from './read-saved-json.ts';
import type { ChangeOfMind, ModAPI } from './types.ts';

interface SavedChanges {
  readonly changes: readonly ChangeOfMind[];

  // the newest message the model had read, or null when no answer is saved
  readonly lastReadID: string | null;

  // false when the file is there but holds no answer
  readonly isReadable: boolean;
}

export async function readSavedChanges($: Pick<ModAPI, 'fs'>, path: string): Promise<SavedChanges> {
  const saved = await readSavedJSON($, path);

  const lastReadID = saved.fields['lastReadID'];
  const changes = saved.fields['changes'];

  if (
    typeof lastReadID === 'string' &&
    Array.isArray(changes) &&
    changes.every((change: unknown) => isChange(change))
  ) {
    return { changes, lastReadID, isReadable: true };
  }

  const isAbsent = saved.isReadable && Object.keys(saved.fields).length === 0;

  return { changes: [], lastReadID: null, isReadable: isAbsent };
}

function isChange(value: unknown): value is ChangeOfMind {
  return isRecord(value) && isListOfIDs(value['earlierIDs']) && isListOfIDs(value['laterIDs']);
}

function isListOfIDs(value: unknown): boolean {
  return Array.isArray(value) && value.every((id: unknown) => typeof id === 'string');
}
