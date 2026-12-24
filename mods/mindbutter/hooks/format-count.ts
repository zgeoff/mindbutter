import { formatNumber } from './format-number.ts';

export function formatCount(count: number): string {
  return count === 1 ? '1 message' : `${formatNumber(count)} messages`;
}
