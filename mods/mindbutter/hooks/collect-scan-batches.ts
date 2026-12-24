import { MAX_SCAN_BYTES } from './constants.ts';
import type { ScoreRequest } from './types.ts';

interface ScannedLines {
  readonly id: string;

  // counted from 1, as the scan reports them
  readonly firstLine: number;
  readonly lastLine: number;
}

export interface ScanBatch {
  readonly text: string;
  readonly messages: readonly ScannedLines[];
}

// two blank lines, so that a finding widened by a line never reaches the next message
const SEPARATOR = '\n\n\n';

// The text that would be sent for each message, and the longer text it was cut from, joined into
// inputs for the secret scan. A cut can go through a secret and leave a part the scan can't know.
export function collectScanBatches(requests: readonly ScoreRequest[]): ScanBatch[] {
  const batches: ScanBatch[] = [];

  const encoder = new TextEncoder();

  let texts: string[] = [];
  let messages: ScannedLines[] = [];
  let bytes = 0;
  let nextLine = 1;

  const endBatch = (): void => {
    if (messages.length > 0) {
      batches.push({ text: texts.join(SEPARATOR), messages });
    }

    texts = [];
    messages = [];
    bytes = 0;
    nextLine = 1;
  };

  for (const request of requests) {
    const text = [
      request.state.agent_message_before,
      request.state.user_message,
      request.state.what_the_reply_settled,
      ...request.sources,
    ].join('\n');

    const size = encoder.encode(text).length + SEPARATOR.length;

    if (bytes + size > MAX_SCAN_BYTES) {
      endBatch();
    }

    const lastLine = nextLine + text.split('\n').length - 1;

    texts.push(text);
    messages.push({ id: request.id, firstLine: nextLine, lastLine });

    bytes += size;
    nextLine = lastLine + SEPARATOR.length;
  }

  endBatch();

  return batches;
}
