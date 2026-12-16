export interface WindowPlan {
  // The first byte to read. One byte before `start` when the read has to tell whether `start` begins
  // a line.
  readonly readFrom: number;

  // One past the last byte to read.
  readonly end: number;

  // Whether `readFrom` is mid-file and so may not begin a line.
  readonly needsAlignment: boolean;

  // Whether only a complete line counts, as when the read goes to the end of a file that a writer
  // may still be appending to.
  readonly requiresNewlineEnd: boolean;
}

// Plans the bytes to read from a file of `size` bytes: from the offset `from` up to `to`, or to the
// end of the file. A `from` past the end means the file was replaced, so the read starts at 0. A
// stretch longer than `limit` bytes reads its last `limit` bytes, the first only to find a line start.
export interface ByteRange {
  readonly from: number;
  readonly to?: number | undefined;
}

export function pickWindow(size: number, range: ByteRange, limit: number): WindowPlan {
  const end = Math.min(range.to ?? size, size);
  const from = range.from > end ? 0 : range.from;
  const isCut = end - from > limit;
  const start = isCut ? end - limit + 1 : from;

  return {
    readFrom: isCut && start > 0 ? start - 1 : start,
    end,
    needsAlignment: isCut && start > 0,
    requiresNewlineEnd: range.to === undefined,
  };
}
