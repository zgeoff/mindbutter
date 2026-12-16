import { collectQueryWords } from '@mindbutter/decisions';

// The FTS5 query for the words of a text: each word in double quotes, with any double quote inside
// it doubled, joined with OR, so no word reads as FTS5 syntax. Null means the text has no word.
export function buildKeywordQuery(text: string): string | null {
  const words = collectQueryWords(text).map((word) => `"${word.replaceAll('"', '""')}"`);

  return words.length === 0 ? null : words.join(' OR ');
}
