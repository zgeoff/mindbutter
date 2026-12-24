import { readSavedJSON } from './read-saved-json.ts';
import type { ModAPI, ShortReplyLines } from './types.ts';

interface SavedLines {
  readonly lines: ShortReplyLines;

  // false when the file is there but holds no JSON object
  readonly isReadable: boolean;
}

export async function readSavedLines($: Pick<ModAPI, 'fs'>, path: string): Promise<SavedLines> {
  const saved = await readSavedJSON($, path);

  const lines: Record<string, string | null> = {};

  for (const [id, line] of Object.entries(saved.fields)) {
    if (line === null || typeof line === 'string') {
      lines[id] = line;
    }
  }

  return { lines, isReadable: saved.isReadable };
}
