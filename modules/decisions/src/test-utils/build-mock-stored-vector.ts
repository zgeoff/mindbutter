import { toStoredVector } from '../search/to-stored-vector.ts';

// The stored vector of 256 numbers that `valueAt` gives, after the normalising and scaling that
// every stored vector goes through.
export function buildMockStoredVector(valueAt: (index: number) => number): Int8Array {
  return toStoredVector(Float32Array.from({ length: 256 }, (_, index) => valueAt(index)));
}
