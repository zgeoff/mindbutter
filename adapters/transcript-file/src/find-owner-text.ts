import { isRecord } from '@zgeoff/std';
import { collectContentTexts } from './collect-content-texts.ts';

// The owner's message in one line of a transcript, or null when the line holds none. A line that
// carries a tool's result is not the owner speaking, and neither is a message the tool marks as its
// own (`isMeta`).
export function findOwnerText(line: unknown): string | null {
  if (!isRecord(line)) {
    return null;
  }

  if (line['type'] === 'user' && line['isMeta'] !== true) {
    return findClaudeOwnerText(line['message']);
  }

  if (line['type'] === 'response_item' && isRecord(line['payload'])) {
    const payload = line['payload'];

    return payload['type'] === 'message' && payload['role'] === 'user'
      ? joinTexts(collectContentTexts(payload['content']))
      : null;
  }

  return null;
}

function findClaudeOwnerText(message: unknown): string | null {
  if (!isRecord(message) || message['role'] !== 'user') {
    return null;
  }

  const content = message['content'];

  if (
    Array.isArray(content) &&
    content.some((block: unknown) => isRecord(block) && block['type'] === 'tool_result')
  ) {
    return null;
  }

  return joinTexts(collectContentTexts(content));
}

function joinTexts(texts: readonly string[]): string | null {
  const text = texts.join('\n').trim();

  return text === '' ? null : text;
}
