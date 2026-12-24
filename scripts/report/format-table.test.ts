import { expect, test } from 'bun:test';
import { formatTable } from './format-table.ts';

test('it pads each column to its widest value', () => {
  expect(
    formatTable([
      { model: 'sonnet', usd: null },
      { model: 'a', usd: 12 },
    ]),
  ).toBe('model   usd\nsonnet  -\na       12');
});

test('it says there are no rows', () => {
  expect(formatTable([])).toBe('(none)');
});
