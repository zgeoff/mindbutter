import { isRecord } from './is-record.ts';
import { parseJSON } from './parse-json.ts';
import { readLines } from './read-lines.ts';
import type { ModAPI, ShortReplyLines } from './types.ts';

interface SavedLines {
  readonly lines: ShortReplyLines;

  // false when the file is there but holds no JSON object
  readonly isReadable: boolean;
}

export async function readSavedLines($: Pick<ModAPI, 'fs'>, path: string): Promise<SavedLines> {
  if (!(await $.fs.exists(path))) {
    return { lines: {}, isReadable: true };
  }

  const fileLines = await readLines($, path, () => true);

  const saved = parseJSON(fileLines.join('\n'));

  if (!isRecord(saved)) {
    return { lines: {}, isReadable: false };
  }

  const lines: Record<string, string | null> = {};

  for (const [id, line] of Object.entries(saved)) {
    if (line === null || typeof line === 'string') {
      lines[id] = line;
    }
  }

  return { lines, isReadable: true };
}
