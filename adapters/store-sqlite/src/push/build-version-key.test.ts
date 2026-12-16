import { expect, test } from 'bun:test';
import { buildVersionKey } from './build-version-key.ts';

test('it gives two versions of one decision two keys', () => {
  expect([buildVersionKey('dec_1', 1), buildVersionKey('dec_1', 2)]).toStrictEqual([
    'dec_1@1',
    'dec_1@2',
  ]);
});
