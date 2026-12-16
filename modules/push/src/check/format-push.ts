import type { DecisionText } from '../types.ts';

const HEADER =
  "mindbutter: a decision of the owner's bears on what you are doing. Follow it, or tell the owner why not.";

const PUSH_LIMIT = 2000;

export interface PushedMatch {
  readonly text: DecisionText;
  readonly phrase: string;
}

// The text for the agent's context: a header, then a block for each decision with its text and
// reason, each cut at 600 characters. To stay within 2,000 characters in all, the last blocks that
// don't fit show as the decision's ID and title with a pointer to `decisions.get`.
export function formatPush(entries: readonly PushedMatch[]): string {
  const full = entries.map((entry) => buildFullBlock(entry));
  const compact = entries.map((entry) => buildCompactBlock(entry));
  const shown = [...full];

  for (let index = shown.length - 1; index >= 0 && measure(shown) > PUSH_LIMIT; index -= 1) {
    shown[index] = compact[index] ?? '';
  }

  return [HEADER, ...shown].join('\n');
}

function buildFullBlock(entry: PushedMatch): string {
  return [
    buildHeadline(entry),
    `  ${cutText(entry.text.decision)}`,
    `  Why: ${cutText(entry.text.why)}`,
  ].join('\n');
}

function buildHeadline(entry: PushedMatch): string {
  return `- ${entry.text.decisionID} ${entry.text.title} (matched "${entry.phrase}")`;
}

const FIELD_LIMIT = 600;
const POINTER = '… read it in full with decisions.get';

// One line of at most 600 characters, the pointer included when it was cut.
function cutText(text: string): string {
  const line = text.replaceAll(/\s+/gu, ' ').trim();

  return line.length <= FIELD_LIMIT
    ? line
    : `${line.slice(0, FIELD_LIMIT - POINTER.length)}${POINTER}`;
}

function buildCompactBlock(entry: PushedMatch): string {
  return `${buildHeadline(entry)} ${POINTER}`;
}

function measure(blocks: readonly string[]): number {
  return [HEADER, ...blocks].join('\n').length;
}
