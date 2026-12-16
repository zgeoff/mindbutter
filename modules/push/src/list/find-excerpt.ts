// Up to 200 characters of the first text that holds the phrase, around the phrase, or null when no
// text holds it. The phrase matched by stems, so a word that isn't found whole is found by its
// first letters: "entries" for "entry".
export function findExcerpt(texts: readonly string[], phrase: string): string | null {
  const words = phrase
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');

  if (words.length === 0) {
    return null;
  }

  const separator = String.raw`[^\p{L}\p{N}]+`;

  const patterns = [
    words.map((word) => escapePattern(word)),
    words.map(
      (word) => `${escapePattern(word.slice(0, Math.max(3, word.length - 2)))}[\\p{L}\\p{N}]*`,
    ),
  ].map((parts) => new RegExp(parts.join(separator), 'iu'));

  for (const pattern of patterns) {
    for (const text of texts) {
      const line = text.replaceAll(/\s+/gu, ' ').trim();
      const found = pattern.exec(line);

      if (found !== null) {
        return cutAround(line, found.index, found[0].length);
      }
    }
  }

  return null;
}

function escapePattern(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

const EXCERPT_LENGTH = 200;

function cutAround(line: string, index: number, length: number): string {
  const start = Math.max(0, index - Math.floor((EXCERPT_LENGTH - length) / 2));

  return line.slice(start, start + EXCERPT_LENGTH);
}
