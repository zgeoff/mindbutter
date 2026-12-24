import { isRecord } from './is-record.ts';
import { parseJSON } from './parse-json.ts';
import type { ChangeOfMind } from './types.ts';

// The changes of mind by message ID, or null when the reply holds no readable list. A number that
// names no message is dropped.
export function parseChangesAnswer(
  text: string,
  ids: readonly string[],
): readonly ChangeOfMind[] | null {
  const answer = parseJSON(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));

  if (!Array.isArray(answer)) {
    return null;
  }

  const entries: readonly unknown[] = answer;
  const changes: ChangeOfMind[] = [];

  for (const entry of entries) {
    if (!isRecord(entry) || !Array.isArray(entry['earlier']) || !Array.isArray(entry['later'])) {
      return null;
    }

    const earlierIDs = collectNamedIDs(entry['earlier'], ids);
    const laterIDs = collectNamedIDs(entry['later'], ids);

    if (earlierIDs.length + laterIDs.length > 0) {
      changes.push({ earlierIDs, laterIDs });
    }
  }

  return changes;
}

function collectNamedIDs(numbers: readonly unknown[], ids: readonly string[]): string[] {
  return numbers.flatMap((number) => {
    const id = typeof number === 'number' ? ids[number - 1] : undefined;

    return id === undefined ? [] : [id];
  });
}
