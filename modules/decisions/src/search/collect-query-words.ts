// The words of a search query: the text split at white space and at every control character, with
// each word that has no letter or digit left out. Every store reads a query's words from here, so a
// control character inside a word, such as a NUL, splits it the same way in each.
export function collectQueryWords(query: string): string[] {
  return query.split(/[\s\p{Cc}]+/u).filter((word) => /[\p{L}\p{N}]/u.test(word));
}
