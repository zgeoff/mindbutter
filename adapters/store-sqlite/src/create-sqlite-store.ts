import type {
  DecisionStore,
  ReadVersion,
  StoreSnapshot,
  StoreTransaction,
  StoredVersion,
} from '@mindbutter/decisions';
import { buildSQLiteDialect } from '@zgeoff/kysely-bun-sqlite';
import { Kysely, sql } from 'kysely';
import { openStoreDatabase } from './open-store-database.ts';
import { buildVersionRow } from './rows/build-version-row.ts';
import { parseChange } from './rows/parse-change.ts';
import { latestRowsSchema, parseLatestRow } from './rows/parse-latest-row.ts';
import { parseVersionRow } from './rows/parse-version-row.ts';
import type { StoreTables } from './types.ts';

export interface SQLiteStore {
  readonly store: DecisionStore;
  readonly close: () => Promise<void>;
}

// Opens the database file at `path`, migrates it, and returns the DecisionStore on it. Every
// transaction runs BEGIN IMMEDIATE on the one connection it holds, so it has the write lock before
// it reads. Calls on this store overlap one after another, because they share that connection.
export async function createSQLiteStore(path: string): Promise<SQLiteStore> {
  const sqlite = await openStoreDatabase(path);

  const db = new Kysely<StoreTables>({ dialect: buildSQLiteDialect(sqlite) });

  return {
    store: {
      readSnapshot: (work) => runSnapshot(db, work),
      transact: (work) => runTransaction(db, work),
      readDecision: (decisionID) => readVersions(db, decisionID),
      readLatest: () => readLatestVersions(db),
      attachSource: async (decisionID, version, transcript) => {
        // The append-only trigger fires before ON CONFLICT DO NOTHING would, so the insert skips a
        // version that already has a source.
        await sql`
          INSERT INTO version_sources (decision_id, version, transcript_path, tool_use_id)
          SELECT ${decisionID}, ${version}, ${transcript.path}, ${transcript.toolUseID}
          WHERE NOT EXISTS (
            SELECT 1 FROM version_sources WHERE decision_id = ${decisionID} AND version = ${version}
          )
        `.execute(db);
      },
    },
    close: async () => {
      await db.destroy();

      sqlite.close();
    },
  };
}

// A deferred BEGIN takes no lock. In WAL mode, the first read fixes the snapshot that every later
// read in the transaction sees, while writers on other connections go on.
function runSnapshot<Result>(
  db: Kysely<StoreTables>,
  work: (snapshot: StoreSnapshot) => Promise<Result>,
): Promise<Result> {
  return db.connection().execute(async (connection) => {
    await sql`BEGIN`.execute(connection);

    try {
      const result = await work({
        readDecision: (decisionID) => readVersions(connection, decisionID),
        readLatest: () => readLatestVersions(connection),
      });

      await sql`COMMIT`.execute(connection);

      return result;
    } catch (error) {
      await sql`ROLLBACK`.execute(connection);

      throw error;
    }
  });
}

async function readVersions(db: Kysely<StoreTables>, decisionID: string) {
  const rows = await db
    .selectFrom('decision_versions')
    .leftJoin('version_sources', (join) =>
      join
        .onRef('version_sources.decision_id', '=', 'decision_versions.decision_id')
        .onRef('version_sources.version', '=', 'decision_versions.version'),
    )
    .selectAll('decision_versions')
    .select(['version_sources.transcript_path', 'version_sources.tool_use_id'])
    .where('decision_versions.decision_id', '=', decisionID)
    .orderBy('decision_versions.version')
    .execute();

  return rows.map((row) => parseVersionRow(row));
}

async function readLatestVersions(db: Kysely<StoreTables>) {
  const result = await sql`
    SELECT latest.decision_id, latest.version, latest.change, latest.reason, latest.title,
      latest.holds, latest.replaces, latest.triggers, latest.owner_words, latest.where_repo,
      latest.where_branch, latest.where_session_id, latest.agent, latest.cwd, latest.session_id,
      latest.written_at, first.written_at AS recorded_at
    FROM decision_versions AS latest
    JOIN (SELECT decision_id, MAX(version) AS version FROM decision_versions GROUP BY decision_id) AS top
      ON top.decision_id = latest.decision_id AND top.version = latest.version
    JOIN decision_versions AS first ON first.decision_id = latest.decision_id AND first.version = 1
  `.execute(db);

  return latestRowsSchema.parse(result.rows).map((row) => parseLatestRow(row));
}

function runTransaction<Result>(
  db: Kysely<StoreTables>,
  work: (tx: StoreTransaction) => Promise<Result>,
): Promise<Result> {
  return db.connection().execute(async (connection) => {
    await sql`BEGIN IMMEDIATE`.execute(connection);

    try {
      const result = await work(buildTransaction(connection));

      await sql`COMMIT`.execute(connection);

      return result;
    } catch (error) {
      await sql`ROLLBACK`.execute(connection);

      throw error;
    }
  });
}

function buildTransaction(connection: Kysely<StoreTables>): StoreTransaction {
  return {
    readDecision: async (decisionID) => {
      const versions = await readVersions(connection, decisionID);

      return versions.map((version) => toStoredVersion(version));
    },
    readLatest: () => readLatestVersions(connection),
    readWrite: async (requestHash) => {
      const row = await connection
        .selectFrom('decision_versions')
        .select(['decision_id', 'version', 'change', 'reason'])
        .where('request_hash', '=', requestHash)
        .executeTakeFirst();

      if (row === undefined) {
        return null;
      }

      const change = parseChange(row.change, row.reason);

      return { kind: change.kind, decisionID: row.decision_id, version: row.version };
    },
    appendVersion: async (version, requestHash) => {
      await connection
        .insertInto('decision_versions')
        .values(buildVersionRow(version, requestHash))
        .execute();
    },
  };
}

function toStoredVersion(version: ReadVersion): StoredVersion {
  const { transcript: _, ...stored } = version;

  return stored;
}
