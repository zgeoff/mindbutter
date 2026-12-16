import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { Migration } from 'kysely/migration';
import { buildSearchRowSelect } from '../search/build-search-row-select.ts';

// The search tables are projections of the latest versions. `decision_search` holds a row for each
// decision, and each append rewrites it. `decision_vectors` holds a row for each chunk of the
// text of the version encoded. The migration indexes the decisions already stored.
export const searchMigration: Migration = {
  up: async (db: Kysely<unknown>) => {
    await sql`CREATE VIRTUAL TABLE decision_search USING fts5(
      decision_id UNINDEXED, title, decision, why, rejected, triggers,
      tokenize = 'porter unicode61'
    )`.execute(db);

    await sql`CREATE TABLE decision_vectors (
      decision_id text NOT NULL,
      chunk integer NOT NULL CHECK (chunk >= 0),
      version integer NOT NULL CHECK (version >= 1),
      vector blob NOT NULL CHECK (length(vector) = 256),
      PRIMARY KEY (decision_id, chunk)
    ) STRICT`.execute(db);

    await sql`
      INSERT INTO decision_search (decision_id, title, decision, why, rejected, triggers)
      ${buildSearchRowSelect()}
      WHERE v.version = (
        SELECT MAX(version) FROM decision_versions WHERE decision_id = v.decision_id
      )
    `.execute(db);
  },
};
