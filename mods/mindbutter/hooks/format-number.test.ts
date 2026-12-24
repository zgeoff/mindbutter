import { expect, test } from 'bun:test';
import { formatNumber } from './format-number.ts';

test('it separates the thousands', () => {
  expect(formatNumber(1_234_567)).toBe('1,234,567');
});
