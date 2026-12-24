import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import type { ModelRequest } from './types.ts';

interface ParsedRequest extends ModelRequest {
  readonly id: string;
}

// The model request behind a transcript row, or null for a row that is none of the main loop's.
export function parseRequest(row: unknown): ParsedRequest | null {
  if (!isRecord(row) || row['type'] !== 'assistant' || row['isSidechain'] === true) {
    return null;
  }

  const message = row['message'];
  const timestamp = row['timestamp'];

  if (!isRecord(message) || typeof timestamp !== 'string') {
    return null;
  }

  const id = message['id'];
  const model = message['model'];
  const usage = message['usage'];

  // the model of a row that Claude Code wrote itself
  if (typeof id !== 'string' || typeof model !== 'string' || model === '<synthetic>') {
    return null;
  }

  const fields = ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'];

  const promptTokens = fields.reduce((total, field) => {
    const count = isRecord(usage) ? usage[field] : 0;

    return total + (typeof count === 'number' ? count : 0);
  }, 0);

  return { id, model, atMs: Date.parse(timestamp), promptTokens };
}
