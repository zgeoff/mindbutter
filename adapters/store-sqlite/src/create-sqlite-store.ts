import type { Logger } from '@logtape/logtape';
import { openStoreDatabase } from './open-store-database.ts';
import { openStores } from './open-stores.ts';
import type { SQLiteStore } from './open-stores.ts';

// Opens the database file at `path`, migrates it, and returns the DecisionStore on it, with the
// trigger phrases of the push store already stemmed.
export async function createSQLiteStore(path: string, logger: Logger): Promise<SQLiteStore> {
  const sqlite = await openStoreDatabase(path);

  const store = openStores(sqlite, logger);

  try {
    await store.refreshTriggers();
  } catch (error) {
    await store.close();

    throw error;
  }

  return store;
}
