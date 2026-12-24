import { isRecord } from './is-record.ts';

// The text blocks of a transcript row's content, which is a string or a list of blocks.
export function collectContentTexts(content: unknown): string[] {
  if (typeof content === 'string') {
    return [content];
  }

  if (!Array.isArray(content)) {
    return [];
  }

  return content.flatMap((block: unknown) =>
    isRecord(block) && block['type'] === 'text' && typeof block['text'] === 'string'
      ? [block['text']]
      : [],
  );
}
