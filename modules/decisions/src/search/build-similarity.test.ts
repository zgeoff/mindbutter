import { expect, test } from 'bun:test';
import { buildSimilarity } from './build-similarity.ts';
import { toStoredVector } from './to-stored-vector.ts';

test('it gives a vector a similarity of about 1 with itself', () => {
  const vector = toStoredVector(Float32Array.from({ length: 256 }, (_, index) => Math.sin(index)));

  expect(buildSimilarity(vector, vector)).toBeWithin(0.95, 1.05);
});

test('it gives opposite vectors a similarity of about -1', () => {
  const vector = Float32Array.from({ length: 256 }, (_, index) => Math.sin(index));

  const similarity = buildSimilarity(
    toStoredVector(vector),
    toStoredVector(vector.map((value) => -value)),
  );

  expect(similarity).toBeWithin(-1.05, -0.95);
});
