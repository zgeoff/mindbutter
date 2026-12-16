import { isRecord } from '@zgeoff/std';
import { collectContentTexts } from './collect-content-texts.ts';

// The owner's message in one line of a transcript, or null when the line holds none. A tool result,
// a message Claude Code marks `isMeta`, and a Codex role-user `response_item` are not the owner
// speaking: Codex writes injected context, such as AGENTS.md, as those, and the prompt as an event.
export function findOwnerText(line: unknown): string | null {
  if (!isRecord(line)) {
    return null;
  }

  if (line['type'] === 'user' && line['isMeta'] !== true) {
    return findClaudeOwnerText(line['message']);
  }

  if (line['type'] === 'event_msg' && isRecord(line['payload'])) {
    return findCodexOwnerText(line['payload']);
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

// Older Codex logs a `user_message` event with the text; newer Codex logs an `item_completed` event
// whose item is a `UserMessage`.
function findCodexOwnerText(payload: Record<string, unknown>): string | null {
  if (payload['type'] === 'user_message' && typeof payload['message'] === 'string') {
    return joinTexts([payload['message']]);
  }

  const item = payload['item'];

  return payload['type'] === 'item_completed' && isRecord(item) && item['type'] === 'UserMessage'
    ? joinTexts(collectContentTexts(item['content']))
    : null;
}
