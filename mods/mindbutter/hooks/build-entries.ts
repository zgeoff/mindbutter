import { formatMessage } from './format-message.ts';
import type { Entry, ShortReplyLines, TypedMessage } from './types.ts';

export function buildEntries(
  messages: readonly TypedMessage[],
  lines: ShortReplyLines,
): readonly Entry[] {
  return messages.map((message) => ({
    id: message.id,
    text: formatMessage('-', message.text, '  ', lines[message.id] ?? null),
  }));
}
