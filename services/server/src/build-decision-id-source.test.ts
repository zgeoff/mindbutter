import { expect, test } from 'bun:test';
import { buildDecisionIDSource } from './build-decision-id-source.ts';

test('it makes an ID of dec_ and ten letters or digits from the random bytes', () => {
  const newID = buildDecisionIDSource((bytes) => {
    bytes.set([0, 1, 26, 27, 52, 61, 62, 63, 124, 255]);
  });

  expect(newID()).toBe('dec_abAB09abah');
});
