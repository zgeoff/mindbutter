import { MAX_LIST_CHARACTERS, WHOLE_HEADING } from './constants.ts';
import type { Entry } from './types.ts';

// The list of every message, or null when it is over the limit.
export function findWholeList(entries: readonly Entry[]): string | null {
  const text = `${WHOLE_HEADING}\n\n${entries.map((entry) => entry.text).join('\n')}`;

  return text.length <= MAX_LIST_CHARACTERS ? text : null;
}
