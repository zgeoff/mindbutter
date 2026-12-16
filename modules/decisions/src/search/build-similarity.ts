import { INT8_MAX, STORED_RANGE } from './to-stored-vector.ts';

// The cosine similarity of two stored vectors.
export function buildSimilarity(first: Int8Array, second: Int8Array): number {
  let sum = 0;

  for (const [index, value] of first.entries()) {
    sum += value * (second[index] ?? 0);
  }

  return sum * (STORED_RANGE / INT8_MAX) ** 2;
}
