// Up to 200 characters of the first text that holds the phrase, around the phrase, or null when no
// text holds it. The phrase matched by stems, so a word that isn't found whole is found by its
// first letters: "entries" for "entry".
export function findExcerpt(texts: readonly string[], phrase: string): string | null {
  const words = fold(phrase)
    .text.split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');

  if (words.length === 0) {
    return null;
  }

  const separator = String.raw`[^\p{L}\p{N}]+`;
  const before = String.raw`(?<![\p{L}\p{N}])`;
  const after = String.raw`(?![\p{L}\p{N}])`;

  // Whole words first, as the matcher compares them, then each word by its first letters.
  const patterns = [
    `${before}${words.map((word) => escapePattern(word)).join(separator)}${after}`,
    `${before}${words
      .map((word) => `${escapePattern(word.slice(0, Math.max(3, word.length - 2)))}[\\p{L}\\p{N}]*`)
      .join(separator)}`,
  ].map((source) => new RegExp(source, 'u'));

  const lines = texts
    .map((text) => text.replaceAll(/\s+/gu, ' ').trim())
    .map((line) => ({
      line,
      folded: fold(line),
    }));

  for (const pattern of patterns) {
    for (const entry of lines) {
      const found = pattern.exec(entry.folded.text);

      if (found !== null) {
        const start = entry.folded.starts[found.index] ?? 0;
        const end = entry.folded.starts[found.index + found[0].length] ?? entry.line.length;

        return cutAround(entry.line, start, end - start);
      }
    }
  }

  return null;
}

interface Folded {
  readonly text: string;

  // For each character of `text`, where its letter starts in the line it was folded from.
  readonly starts: readonly number[];
}

// Lower-cases a line and takes the accents off its letters, as the matcher's tokenizer does, so
// "résumé" and "resume" are one word. `starts` leads each character back to the line.
function fold(line: string): Folded {
  let text = '';
  const starts: number[] = [];
  let index = 0;

  for (const letter of line) {
    const folded = letter.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();

    starts.push(...Array.from<number>({ length: folded.length }).fill(index));

    text += folded;
    index += letter.length;
  }

  return { text, starts };
}

function escapePattern(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

const EXCERPT_LENGTH = 200;

function cutAround(line: string, index: number, length: number): string {
  const start = Math.max(0, index - Math.floor((EXCERPT_LENGTH - length) / 2));

  return line.slice(start, start + EXCERPT_LENGTH);
}
