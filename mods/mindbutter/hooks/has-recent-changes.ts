import type { TypedMessage } from './types.ts';

// Whether at most `maxUnread` messages were typed after the last one that the model had read. An ID
// the transcript doesn't hold says nothing of what was read.
export function hasRecentChanges(
  messages: readonly TypedMessage[],
  lastReadID: string | null,
  maxUnread: number,
): boolean {
  const lastRead = messages.findLastIndex((message) => message.id === lastReadID);

  return lastRead !== -1 && messages.length - 1 - lastRead <= maxUnread;
}
