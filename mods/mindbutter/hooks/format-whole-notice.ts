import { formatCount } from './format-count.ts';

export function formatWholeNotice(count: number): string {
  return count === 1 ? 'Handed back your 1 message' : `Handed back all ${formatCount(count)}`;
}
