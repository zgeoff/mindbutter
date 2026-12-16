import { expect, test } from 'bun:test';
import { toStoredVector } from './to-stored-vector.ts';

test('it cuts a vector to its first 256 numbers', () => {
  const stored = toStoredVector(new Float32Array(768).fill(0.05));

  expect(stored.length).toBe(256);
});

test('it scales a number of 0.3 after normalising to 127, and clips a larger one', () => {
  const vector = new Float32Array(256);

  vector[0] = 3;
  vector[1] = -3;

  // Normalised, each is about 0.707, past the range of 0.3.
  expect(toStoredVector(vector).slice(0, 3)).toStrictEqual(Int8Array.of(127, -127, 0));
});

test('it normalises the cut vector again before it scales', () => {
  const vector = new Float32Array(512).fill(0.01);

  // 256 equal numbers normalise to 1/16 each, which is 0.0625 / 0.3 * 127 = 26.46.
  expect(toStoredVector(vector).at(0)).toBe(26);
});

test('it stores a vector of zeros as zeros', () => {
  expect(toStoredVector(new Float32Array(256)).slice(0, 2)).toStrictEqual(Int8Array.of(0, 0));
});
