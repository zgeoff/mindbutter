import invariant from 'tiny-invariant';
import type { EncodeAs, Encoder } from '../types.ts';

interface FakeEncoderOptions {
  // Words that mean the same: each key encodes as its value.
  readonly synonyms?: Readonly<Record<string, string>>;

  // The most words that splitText leaves in a chunk.
  readonly chunkWords?: number;

  // Runs once for each text encoded, so a test can move its clock.
  readonly onText?: () => void;
}

export interface FakeEncoder extends Encoder {
  readonly calls: { readonly texts: readonly string[]; readonly as: EncodeAs }[];
}

// The second adapter of Encoder: each word, or the word a synonym stands for, has its own fixed
// direction spread over every number of the vector, and a text is the sum of its words' directions.
// Two texts with words in common are similar, and two with none are not.
const DEFAULT_CHUNK_WORDS = 100;

export function buildFakeEncoder(options: FakeEncoderOptions = {}): FakeEncoder {
  const dimensions = new Map<string, number>();

  const calls: { texts: readonly string[]; as: EncodeAs }[] = [];
  const chunkWords = options.chunkWords ?? DEFAULT_CHUNK_WORDS;

  return {
    calls,
    encode: (texts, as) => {
      calls.push({ texts, as });

      return Promise.resolve(
        texts.map((text) => {
          options.onText?.();

          return encodeText(text, dimensions, options.synonyms ?? {});
        }),
      );
    },
    splitText: (text) => {
      const words = text.split(/\s+/u).filter((word) => word !== '');

      return Array.from({ length: Math.max(1, Math.ceil(words.length / chunkWords)) }, (_, index) =>
        words.slice(index * chunkWords, (index + 1) * chunkWords).join(' '),
      );
    },
  };
}

const WIDTH = 256;

function encodeText(
  text: string,
  dimensions: Map<string, number>,
  synonyms: Readonly<Record<string, string>>,
): Float32Array {
  const vector = new Float32Array(WIDTH);

  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const concept = synonyms[word] ?? word;

    if (!dimensions.has(concept)) {
      dimensions.set(concept, dimensions.size);
    }

    const index = dimensions.get(concept);

    invariant(index !== undefined, 'the fake encoder numbers each word');

    for (const [position, value] of buildDirection(index + 1).entries()) {
      vector[position] = (vector[position] ?? 0) + value;
    }
  }

  const norm = Math.hypot(...vector);

  return norm === 0 ? vector : vector.map((value) => value / norm);
}

// A repeatable pseudo-random direction of unit length, from the word's number.
function buildDirection(seed: number): Float32Array {
  let state = seed * 2_654_435_761;

  const direction = Float32Array.from({ length: WIDTH }, () => {
    state = (Math.imul(state ^ (state >>> 15), 2_246_822_519) + 374_761_393) >>> 0;

    return (state >>> 0) / 4_294_967_295 - 0.5;
  });

  const norm = Math.hypot(...direction);

  return direction.map((value) => value / norm);
}
