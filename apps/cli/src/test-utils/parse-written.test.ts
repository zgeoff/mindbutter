import { expect, test } from 'bun:test';
import { parseWritten } from './parse-written.ts';

test('it reads the decision ID and version from the printed JSON', () => {
  const written = parseWritten('{"kind":"recorded","decisionID":"dec_a","version":2}\n');

  expect(written).toStrictEqual({ decisionID: 'dec_a', version: 2 });
});
