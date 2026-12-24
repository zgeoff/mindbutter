import { sliceHead } from './slice-head.ts';
import { sliceTail } from './slice-tail.ts';

// A text over the limit keeps its start and its end, half of the limit each.
export function shortenText(text: string, limit: number): string {
  return text.length > limit
    ? `${sliceHead(text, limit / 2)} […] ${sliceTail(text, limit / 2)}`
    : text;
}
