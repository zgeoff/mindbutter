import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import { parseJSON } from '../../mods/mindbutter/hooks/parse-json.ts';
import { parseRequest } from './parse-request.ts';
import type { ModelRequest } from './types.ts';

interface Transcript {
  readonly requests: readonly ModelRequest[];

  // when the asked-for message was typed, or null when the transcript doesn't hold it
  readonly typedAtMs: number | null;
}

// Reads a transcript a line at a time, because one can pass 100 MB. A request written as several
// rows counts once.
export async function readTranscript(path: string, messageID: string | null): Promise<Transcript> {
  const requests = new Map<string, ModelRequest>();

  let typedAtMs: number | null = null;

  const lines = createInterface({
    input: createReadStream(path),
    crlfDelay: Number.POSITIVE_INFINITY,
  });

  for await (const line of lines) {
    if (line.includes('"type":"assistant"')) {
      const request = parseRequest(parseJSON(line));

      // a row written again after a compaction keeps the time of its first writing
      if (request !== null && !requests.has(request.id)) {
        const { id, ...held } = request;

        requests.set(id, held);
      }
    } else if (messageID !== null && line.includes(messageID)) {
      const row = parseJSON(line);

      if (isRecord(row) && row['uuid'] === messageID && typeof row['timestamp'] === 'string') {
        typedAtMs = Date.parse(row['timestamp']);
      }
    }
  }

  return { requests: [...requests.values()], typedAtMs };
}
