import { expect, test } from 'bun:test';
import { formatWritten } from './format-written.ts';

test('it says what was written and its version', () => {
  const text = formatWritten({ kind: 'recorded', decisionID: 'dec_7Hq2', version: 1 });

  expect(text).toBe('Recorded dec_7Hq2, version 1.');
});
