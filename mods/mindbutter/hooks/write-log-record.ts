import { readLines } from './read-lines.ts';
import type { LogRecord, ModAPI } from './types.ts';

// `$.fs` has no append, so the log is read and written whole. A log that can't be read is left as it
// is, and the write fails.
export async function writeLogRecord(
  $: Pick<ModAPI, 'fs'>,
  path: string,
  record: LogRecord,
): Promise<void> {
  const isThere = await $.fs.exists(path);

  const lines = isThere ? await readLines($, path, (line) => line !== '') : [];

  await $.fs.write(path, `${[...lines, JSON.stringify(record)].join('\n')}\n`);
}
