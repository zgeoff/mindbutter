import { isScore } from './is-score.ts';
import { readSavedJSON } from './read-saved-json.ts';
import type { ModAPI, Scores } from './types.ts';

interface SavedScores {
  readonly scores: Scores;

  // false when the file is there but holds no JSON object
  readonly isReadable: boolean;
}

export async function readSavedScores($: Pick<ModAPI, 'fs'>, path: string): Promise<SavedScores> {
  const saved = await readSavedJSON($, path);

  const scores: Record<string, number> = {};

  for (const [id, score] of Object.entries(saved.fields)) {
    if (isScore(score)) {
      scores[id] = score;
    }
  }

  return { scores, isReadable: saved.isReadable };
}
