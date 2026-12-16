import { Database } from 'bun:sqlite';
import { runStoreMigrations } from './migrations/run-store-migrations.ts';

// Opens the store's file, creating it when missing, and brings its tables up to date. The file runs
// in WAL mode with a 5-second busy timeout, and keeps its append-only triggers firing on a
// replacing insert.
export async function openStoreDatabase(path: string): Promise<Database> {
  const sqlite = new Database(path, { create: true });

  sqlite.run('PRAGMA journal_mode = WAL;');
  sqlite.run('PRAGMA busy_timeout = 5000;');
  sqlite.run('PRAGMA foreign_keys = ON;');

  // Without this, INSERT OR REPLACE deletes a row without firing the append-only delete triggers.
  sqlite.run('PRAGMA recursive_triggers = ON;');

  await runStoreMigrations(sqlite);

  return sqlite;
}
