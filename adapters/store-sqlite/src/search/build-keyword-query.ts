// The FTS5 query for the words of a text: each word in double quotes, with any double quote inside
// it doubled, joined with OR, so no word reads as FTS5 syntax. A word with no letter or digit is
// left out, and null means no word is left.
export function buildKeywordQuery(text: string): string | null {
  // SQLite ends a string at a NUL, which leaves the quote open.
  const readable = text.replaceAll('\u0000', '');

  const words = readable
    .split(/\s+/u)
    .filter((word) => /[\p{L}\p{N}]/u.test(word))
    .map((word) => `"${word.replaceAll('"', '""')}"`);

  return words.length === 0 ? null : words.join(' OR ');
}
