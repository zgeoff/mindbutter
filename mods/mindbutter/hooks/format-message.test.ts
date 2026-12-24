import { expect, test } from 'bun:test';
import { formatMessage } from './format-message.ts';

test('it indents each later line, closes up blank ones and adds the line', () => {
  expect(formatMessage('#1', 'weed the beds\n\n- front first', '   ', 'Agreed.')).toBe(
    '#1 weed the beds\n   - front first [Agreed.]',
  );
});

test('it keeps the first and last 1000 characters of a long message', () => {
  const text = `${'a'.repeat(1000)}middle${'b'.repeat(1000)}`;

  expect(formatMessage('-', text, '  ', null)).toBe(
    `- ${'a'.repeat(1000)} […] ${'b'.repeat(1000)}`,
  );
});
