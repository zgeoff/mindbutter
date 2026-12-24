import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isRecord } from '../../mods/mindbutter/hooks/is-record.ts';
import { parseLog } from './parse-log.ts';
import type { SessionLog } from './types.ts';

export async function readSessionLogs(stateDir: string): Promise<SessionLog[]> {
  const names = await readNames(stateDir);

  return Promise.all(names.map((sessionID) => readSessionLog(stateDir, sessionID)));
}

// The names in a folder, sorted; none when there is no folder.
async function readNames(path: string): Promise<string[]> {
  try {
    const names = await readdir(path);

    return names.toSorted();
  } catch (error) {
    if (isRecord(error) && error['code'] === 'ENOENT') {
      return [];
    }

    throw error;
  }
}

async function readSessionLog(stateDir: string, sessionID: string): Promise<SessionLog> {
  const logDir = join(stateDir, sessionID, 'log');
  let names: string[];

  // a session folder can hold saved lines and no log
  try {
    names = await readNames(logDir);
  } catch {
    return { sessionID, records: [], unreadable: [{ sessionID, file: null }] };
  }

  const files = names.map(async (name) => {
    try {
      return { name, text: await readFile(join(logDir, name), 'utf8') };
    } catch {
      return { name, text: null };
    }
  });

  const read = await Promise.all(files);

  return parseLog(sessionID, read);
}
