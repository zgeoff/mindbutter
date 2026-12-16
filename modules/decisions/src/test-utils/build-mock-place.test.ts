import { expect, test } from 'bun:test';
import { buildMockPlace } from './build-mock-place.ts';

test('it overrides a field of the place', () => {
  expect(buildMockPlace({ sessionID: 's2' })).toStrictEqual({
    cwd: '/home/ada/src/kite',
    sessionID: 's2',
  });
});
