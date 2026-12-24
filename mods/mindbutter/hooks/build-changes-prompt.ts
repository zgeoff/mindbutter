import { formatMessage } from './format-message.ts';
import type { ShortReplyLines, TypedMessage } from './types.ts';

// The wording was tested against the model, so it changes only with a new test of it.
export function buildChangesPrompt(
  messages: readonly TypedMessage[],
  lines: ShortReplyLines,
): string {
  const items = messages
    .map((message, index) =>
      formatMessage(`#${index + 1}`, message.text, '   ', lines[message.id] ?? null),
    )
    .join('\n');

  return `Below is every message a user typed to an AI coding agent in one long session, oldest first and numbered. A line in [brackets] says what a short reply settled.

Find each place where the user changed their mind: a later message cancels, narrows, replaces or reopens something that an earlier message settled, so that an agent acting on the earlier message alone would now be wrong. Read the whole list before you answer, because the two messages can be far apart.

- Count a changed choice, a permission taken back or limited, a hold that was lifted, a rule replaced by another, and a plan dropped.
- Leave out work that was simply finished, a new request on another matter, more detail that agrees with what came before, and the user repeating themselves.
- When you are not sure that the later message is about the same matter, leave it out.

<messages>
${items}
</messages>

Answer with only JSON, an empty array when there are none: [{"earlier":[numbers],"later":[numbers of the message or messages that hold now],"what":"at most 15 words"}]`;
}
