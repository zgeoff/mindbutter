import { expect, test } from 'bun:test';
import { buildIDSource } from './build-id-source.ts';

test('it makes an ID of the prefix and ten letters or digits from the random bytes', () => {
  const newID = buildIDSource('dec_', (bytes) => {
    bytes.set([0, 1, 26, 27, 52, 61, 62, 63, 124, 255]);
  });

  expect(newID()).toBe('dec_abAB09abah');
});

test('it gives each prefix its own IDs', () => {
  const newID = buildIDSource('chk_', (bytes) => {
    bytes.fill(2);
  });

  expect(newID()).toBe('chk_cccccccccc');
});
