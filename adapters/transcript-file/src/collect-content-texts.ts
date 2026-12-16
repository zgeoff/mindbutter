import { isRecord } from '@zgeoff/std';

// The text of a message's content, which either tool writes as a string or as a list of blocks
// that each carry a `text`.
export function collectContentTexts(content: unknown): string[] {
  if (typeof content === 'string') {
    return [content];
  }

  if (!Array.isArray(content)) {
    return [];
  }

  return content.flatMap((block: unknown) =>
    isRecord(block) && typeof block['text'] === 'string' ? [block['text']] : [],
  );
}
