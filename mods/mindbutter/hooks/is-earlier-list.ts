import { CUT_HEADING, WHOLE_HEADING } from './constants.ts';
import type { SessionMessage } from './types.ts';

export function isEarlierList(message: SessionMessage): boolean {
  return [WHOLE_HEADING, CUT_HEADING].some((heading) =>
    message.text.startsWith(`<system-reminder>\n${heading}`),
  );
}
