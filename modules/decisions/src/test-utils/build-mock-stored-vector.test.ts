import { expect, test } from 'bun:test';
import { buildMockStoredVector } from './build-mock-stored-vector.ts';

test('it builds 256 numbers scaled to the stored range', () => {
  const vector = buildMockStoredVector((index) => (index === 0 ? 1 : 0));

  expect([vector.length, vector[0], vector[1]]).toStrictEqual([256, 127, 0]);
});
