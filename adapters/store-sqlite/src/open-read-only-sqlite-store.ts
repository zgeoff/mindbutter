import { Database } from 'bun:sqlite';
import { existsSync } from 'node:fs';
import type { Logger } from '@logtape/logtape';
import { openStores } from './open-stores.ts';
import type { SQLiteStore } from './open-stores.ts';

export type ReadOnlyStoreOpening =
  | ({ readonly kind: 'opened' } & SQLiteStore)
  | { readonly kind: 'missing' };

// Opens the file at `path` for reading only, and never creates or migrates it. A missing file gives
// `{ kind: 'missing' }`, and a write through the returned store fails. A read of a locked file blocks
// this thread, timers included, and throws after `busyTimeoutMs`.
export function openReadOnlySQLiteStore(
  path: string,
  busyTimeoutMs: number,
  logger: Logger,
): ReadOnlyStoreOpening {
  if (!existsSync(path)) {
    return { kind: 'missing' };
  }

  const sqlite = new Database(path, { readonly: true });

  sqlite.run(`PRAGMA busy_timeout = ${busyTimeoutMs};`);

  return { kind: 'opened', ...openStores(sqlite, logger) };
}
