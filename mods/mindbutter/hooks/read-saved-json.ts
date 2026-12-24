import { isRecord } from './is-record.ts';
import { parseJSON } from './parse-json.ts';
import { readLines } from './read-lines.ts';
import type { ModAPI } from './types.ts';

interface SavedJSON {
  // empty when there is no file, or none that can be read
  readonly fields: Readonly<Record<string, unknown>>;

  // false when the file is there but holds no JSON object
  readonly isReadable: boolean;
}

export async function readSavedJSON($: Pick<ModAPI, 'fs'>, path: string): Promise<SavedJSON> {
  if (!(await $.fs.exists(path))) {
    return { fields: {}, isReadable: true };
  }

  const fileLines = await readLines($, path, () => true);

  const saved = parseJSON(fileLines.join('\n'));

  return isRecord(saved) ? { fields: saved, isReadable: true } : { fields: {}, isReadable: false };
}
