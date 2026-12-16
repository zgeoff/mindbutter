import type { Logger } from '@logtape/logtape';
import { buildSQLiteStore } from './build-sqlite-store.ts';
import type { SQLiteStore } from './build-sqlite-store.ts';
import { openStoreDatabase } from './open-store-database.ts';

// Opens the database file at `path`, migrates it, and returns the DecisionStore on it.
export async function createSQLiteStore(path: string, logger: Logger): Promise<SQLiteStore> {
  const sqlite = await openStoreDatabase(path);

  return buildSQLiteStore(sqlite, logger);
}
