import { onTestFinished } from 'bun:test';
import { Database } from 'bun:sqlite';

// Locks the database file at `path` against every other connection, readers too, until the test
// ends. A plain write lock isn't enough: in WAL mode, readers pass it.
export function lockStoreDatabase(path: string): void {
  const sqlite = new Database(path);

  onTestFinished(() => {
    sqlite.close();
  });

  sqlite.run('PRAGMA locking_mode = EXCLUSIVE;');
  sqlite.run('BEGIN EXCLUSIVE;');
}
