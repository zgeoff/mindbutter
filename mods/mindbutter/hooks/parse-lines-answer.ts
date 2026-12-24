import { isRecord } from './is-record.ts';
import { parseJSON } from './parse-json.ts';
import type { ShortReplyLines } from './types.ts';

// The answers to the IDs that were asked about, or null when the reply holds no JSON object. An ID
// the reply misses has no entry, so it is asked about again.
export function parseLinesAnswer(text: string, ids: readonly string[]): ShortReplyLines | null {
  const answer = parseJSON(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

  if (!isRecord(answer)) {
    return null;
  }

  const lines: Record<string, string | null> = {};

  for (const id of ids) {
    const line = Object.hasOwn(answer, id) ? answer[id] : undefined;

    if (line === null) {
      lines[id] = null;
    } else if (typeof line === 'string') {
      // a line break inside a line would read as the start of another message
      lines[id] = line.replaceAll(/\s+/gu, ' ').trim() || null;
    }
  }

  return lines;
}
