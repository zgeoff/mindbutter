import type { Tokenize } from '../match/types.ts';

// The fake's tokenizer: it lower-cases each text and splits it into words, with no stemming.
export function buildLowercaseTokenizer(): Tokenize {
  return (texts) =>
    Promise.resolve(
      texts.map((text) =>
        text
          .toLowerCase()
          .split(/[^\p{L}\p{N}]+/u)
          .filter((word) => word !== ''),
      ),
    );
}
