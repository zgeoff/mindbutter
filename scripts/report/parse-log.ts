import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import { parseJSON } from '../../mods/mindbutter/hooks/parse-json.ts';
import type { LogRecord } from '../../mods/mindbutter/hooks/types.ts';
import { isLogRecord } from './is-log-record.ts';
import type { SessionLog, UnreadableRecord } from './types.ts';

export function parseLog(sessionID: string, text: string): SessionLog {
  const records: LogRecord[] = [];
  const unreadable: UnreadableRecord[] = [];

  for (const [index, line] of text.split('\n').entries()) {
    if (line === '') {
      continue;
    }

    const record = parseJSON(line);

    if (isRecord(record) && isLogRecord(record)) {
      records.push(record);
    } else {
      unreadable.push({ sessionID, line: index + 1 });
    }
  }

  return { sessionID, records, unreadable };
}
