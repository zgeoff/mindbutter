import type { WindowPlan } from './pick-window.ts';

export interface CollectedLines {
  readonly lines: string[];

  // The byte range of the lines, which a later read of the file may start from.
  readonly from: number;
  readonly to: number;
}

const NEWLINE = 0x0a;

// The lines in the bytes of a planned read, from the first line start when the plan needs one, and
// to the last line break when it needs a complete last line. A window that holds no line start
// moves to its end, so a line over the limit never holds a cursor back.
export function collectLines(bytes: Uint8Array, plan: WindowPlan): CollectedLines {
  const lineStart = pickLineStart(bytes, plan);

  if (lineStart === null) {
    return { lines: [], from: plan.end, to: plan.end };
  }

  const lastBreak = bytes.lastIndexOf(NEWLINE);
  const lineEnd = plan.requiresNewlineEnd ? lastBreak + 1 : bytes.length;

  if (lineEnd <= lineStart) {
    const at = plan.readFrom + lineStart;

    return { lines: [], from: at, to: at };
  }

  const text = new TextDecoder().decode(bytes.subarray(lineStart, lineEnd));

  return {
    lines: text.split('\n').filter((line) => line.trim() !== ''),
    from: plan.readFrom + lineStart,
    to: plan.readFrom + lineEnd,
  };
}

// The index of the first byte that starts a line, or null when the window holds no line start.
function pickLineStart(bytes: Uint8Array, plan: WindowPlan): number | null {
  if (!plan.needsAlignment) {
    return 0;
  }

  if (bytes[0] === NEWLINE) {
    return 1;
  }

  const firstBreak = bytes.indexOf(NEWLINE);

  return firstBreak === -1 ? null : firstBreak + 1;
}
