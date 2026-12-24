import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import { parseJSON } from '../../mods/mindbutter/hooks/parse-json.ts';
import type { LogRecord } from '../../mods/mindbutter/hooks/types.ts';
import { isLogRecord } from './is-log-record.ts';
import type { SessionLog, UnreadableRecord } from './types.ts';

interface LogFile {
  readonly name: string;

  // null when the file couldn't be read
  readonly text: string | null;
}

export function parseLog(sessionID: string, files: readonly LogFile[]): SessionLog {
  const records: LogRecord[] = [];
  const unreadable: UnreadableRecord[] = [];

  for (const file of files) {
    const record = file.text === null ? null : parseJSON(file.text);

    if (isRecord(record) && isLogRecord(record)) {
      records.push(record);
    } else {
      unreadable.push({ sessionID, file: file.name });
    }
  }

  return { sessionID, records, unreadable };
}
