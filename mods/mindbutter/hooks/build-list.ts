import {
  CUT_HEADING,
  MAX_LIST_CHARACTERS,
  MAX_MESSAGE_CHARACTERS,
  WHOLE_HEADING,
} from './constants.ts';
import { sliceHead } from './slice-head.ts';
import { sliceTail } from './slice-tail.ts';
import type { ShortReplyLines, TypedMessage } from './types.ts';

interface BuiltList {
  readonly text: string;
  readonly list: 'cut' | 'whole';
  readonly returnedIDs: readonly string[];
  readonly leftOutIDs: readonly string[];
}

export function buildList(messages: readonly TypedMessage[], lines: ShortReplyLines): BuiltList {
  const entries = messages.map((message) => formatEntry(message.text, lines[message.id] ?? null));
  const whole = `${WHOLE_HEADING}\n\n${entries.join('\n')}`;

  if (whole.length <= MAX_LIST_CHARACTERS) {
    return {
      text: whole,
      list: 'whole',
      returnedIDs: messages.map((message) => message.id),
      leftOutIDs: [],
    };
  }

  // the heading and the blank line, then each entry with the line break before it
  let length = CUT_HEADING.length + 1;
  let first = entries.length;

  while (first > 0) {
    const withNext = length + (entries[first - 1]?.length ?? 0) + 1;

    if (withNext > MAX_LIST_CHARACTERS) {
      break;
    }

    length = withNext;
    first -= 1;
  }

  return {
    text: `${CUT_HEADING}\n\n${entries.slice(first).join('\n')}`,
    list: 'cut',
    returnedIDs: messages.slice(first).map((message) => message.id),
    leftOutIDs: messages.slice(0, first).map((message) => message.id),
  };
}

function formatEntry(text: string, line: string | null): string {
  const half = MAX_MESSAGE_CHARACTERS / 2;

  const shortened =
    text.length > MAX_MESSAGE_CHARACTERS
      ? `${sliceHead(text, half)} […] ${sliceTail(text, half)}`
      : text;

  const indented = shortened.replaceAll(/(?:\r\n|\r|\n)+/gu, '\n  ');

  return line === null ? `- ${indented}` : `- ${indented} [${line}]`;
}
