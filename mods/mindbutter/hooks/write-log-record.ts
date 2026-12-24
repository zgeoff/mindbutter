import type { LogRecord, ModAPI } from './types.ts';

// Each record is a file of its own. `$.fs` has no append, and two processes that resume one session
// would each rewrite a shared log over the other's records.
export function writeLogRecord(
  $: Pick<ModAPI, 'fs'>,
  sessionDir: string,
  record: LogRecord,
): Promise<void> {
  return $.fs.write(
    `${sessionDir}/log/${record.runID}-${record.type}.json`,
    `${JSON.stringify(record)}\n`,
  );
}
