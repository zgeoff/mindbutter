import type { PhraseSpan } from '../types.ts';

// Where the phrase's lower-cased words first stand next to each other in order, in the first text
// that holds them, as the fake's matcher compares words; null when no text does.
export function findLowercaseSpan(texts: readonly string[], phrase: string): PhraseSpan | null {
  const wanted = phrase.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

  if (wanted.length === 0) {
    return null;
  }

  for (const [textIndex, text] of texts.entries()) {
    const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)];

    for (let start = 0; start + wanted.length <= words.length; start += 1) {
      const run = words.slice(start, start + wanted.length);
      const [first] = run;
      const last = run.at(-1);

      if (
        first !== undefined &&
        last !== undefined &&
        run.every((word, offset) => word[0].toLowerCase() === wanted[offset])
      ) {
        return { textIndex, start: first.index, end: last.index + last[0].length };
      }
    }
  }

  return null;
}
