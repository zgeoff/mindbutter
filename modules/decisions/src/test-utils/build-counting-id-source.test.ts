import { expect, test } from 'bun:test';
import { buildCountingIDSource } from './build-counting-id-source.ts';

test('it gives each ID once, in order', () => {
  const newDecisionID = buildCountingIDSource();

  expect([newDecisionID(), newDecisionID(), newDecisionID()]).toStrictEqual([
    'dec_1',
    'dec_2',
    'dec_3',
  ]);
});
