import { expect, test } from 'bun:test';
import { buildOwnerLine } from './build-owner-line.ts';

test('it builds one JSON line that ends with a line break', () => {
  const line = buildOwnerLine('add a changelog entry');

  expect([line.endsWith('\n'), JSON.parse(line)]).toStrictEqual([
    true,
    { type: 'user', message: { role: 'user', content: 'add a changelog entry' } },
  ]);
});
