import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import { parseLog } from './parse-log.ts';
import type { SessionLog } from './types.ts';

export async function readSessionLogs(stateDir: string): Promise<SessionLog[]> {
  let names: string[];

  try {
    names = await readdir(stateDir);
  } catch (error) {
    if (isRecord(error) && error['code'] === 'ENOENT') {
      return [];
    }

    throw error;
  }

  const logs = names.toSorted().map(async (sessionID) => {
    try {
      const text = await readFile(join(stateDir, sessionID, 'log.jsonl'), 'utf8');

      return parseLog(sessionID, text);
    } catch (error) {
      // a session folder can hold saved lines and no log
      const isMissing = isRecord(error) && error['code'] === 'ENOENT';

      return { sessionID, records: [], unreadable: isMissing ? [] : [{ sessionID, line: null }] };
    }
  });

  return Promise.all(logs);
}
