import { CUT_HEADING, WHOLE_HEADING } from './constants.ts';
import { formatNumber } from './format-number.ts';
import { formatWholeNotice } from './format-whole-notice.ts';

// After a reload or a resume the counts of the compaction are gone, so the notice counts the
// entries of the list itself: only an entry starts a line with "- ". Returns null for text that
// is no list of this mod's.
export function formatNoticeFromList(list: string): string | null {
  const isWhole = list.startsWith(WHOLE_HEADING);

  if (!isWhole && !list.startsWith(CUT_HEADING)) {
    return null;
  }

  // not a regex with the m flag, which also starts a line at a Unicode line separator
  const count = list.split('\n').filter((line) => line.startsWith('- ')).length;

  return isWhole ? formatWholeNotice(count) : `Handed back ${formatNumber(count)} of your messages`;
}
