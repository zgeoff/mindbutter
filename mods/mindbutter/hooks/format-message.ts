import { MAX_MESSAGE_CHARACTERS } from './constants.ts';
import { shortenText } from './shorten-text.ts';

// A message as one entry of a list: its mark, its text with every later line indented so that it
// can't read as another entry, and its line.
export function formatMessage(
  mark: string,
  text: string,
  indent: string,
  line: string | null,
): string {
  const indented = shortenText(text, MAX_MESSAGE_CHARACTERS).replaceAll(
    /(?:\r\n|\r|\n)+/gu,
    `\n${indent}`,
  );

  return line === null ? `${mark} ${indented}` : `${mark} ${indented} [${line}]`;
}
