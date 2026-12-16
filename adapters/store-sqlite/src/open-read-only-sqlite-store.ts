import { Database } from 'bun:sqlite';
import { existsSync } from 'node:fs';
import type { Logger } from '@logtape/logtape';
import { buildSQLiteStore } from './build-sqlite-store.ts';
import type { SQLiteStore } from './build-sqlite-store.ts';

export type ReadOnlyStoreOpening =
  | ({ readonly kind: 'opened' } & SQLiteStore)
  | { readonly kind: 'missing' };

// Opens the database file at `path` for reading only, and returns the DecisionStore on it. It never
// creates or migrates the file: a missing file gives `{ kind: 'missing' }`. A write through the
// returned store fails.
export function openReadOnlySQLiteStore(path: string, logger: Logger): ReadOnlyStoreOpening {
  if (!existsSync(path)) {
    return { kind: 'missing' };
  }

  const sqlite = new Database(path, { readonly: true });

  sqlite.run('PRAGMA busy_timeout = 5000;');

  return { kind: 'opened', ...buildSQLiteStore(sqlite, logger) };
}
