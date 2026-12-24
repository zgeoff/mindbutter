import { MAX_SHORT_REPLY_CHARACTERS, SHORT_REPLY_BATCH_SIZE } from './constants.ts';
import type { ShortReplyLines, TypedMessage } from './types.ts';

// The short replies with no saved answer, in the batches the model is asked in.
export function collectUnanswered(
  messages: readonly TypedMessage[],
  saved: ShortReplyLines,
): TypedMessage[][] {
  const unanswered = messages.filter(
    (message) =>
      message.text.length <= MAX_SHORT_REPLY_CHARACTERS && !Object.hasOwn(saved, message.id),
  );

  const batches: TypedMessage[][] = [];

  for (let start = 0; start < unanswered.length; start += SHORT_REPLY_BATCH_SIZE) {
    batches.push(unanswered.slice(start, start + SHORT_REPLY_BATCH_SIZE));
  }

  return batches;
}
