import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { Migration } from 'kysely/migration';

// `decision_versions` and `version_sources` are the history: a row of either is never changed or
// deleted, and the triggers refuse it. A version's `reason` is set exactly when its change isn't
// 'recorded'. The JSON columns hold JSON text, and `written_at` is ms since the epoch.
const statements = [
  sql`CREATE TABLE decision_versions (
    decision_id text NOT NULL,
    version integer NOT NULL CHECK (version >= 1),
    change text NOT NULL CHECK (change IN ('recorded', 'corrected', 'retracted')),
    reason text,
    title text NOT NULL,
    decision text NOT NULL,
    why text NOT NULL,
    holds text NOT NULL CHECK (holds IN ('session', 'branch', 'repo', 'everywhere')),
    rejected text NOT NULL,
    replaces text NOT NULL,
    triggers text NOT NULL,
    owner_words text NOT NULL,
    where_repo text,
    where_branch text,
    where_session_id text NOT NULL,
    agent text NOT NULL,
    cwd text NOT NULL,
    session_id text NOT NULL,
    request_hash text NOT NULL UNIQUE,
    written_at integer NOT NULL,
    PRIMARY KEY (decision_id, version),
    CHECK ((change = 'recorded') = (reason IS NULL))
  ) STRICT`,

  sql`CREATE TABLE version_sources (
    decision_id text NOT NULL,
    version integer NOT NULL,
    transcript_path text NOT NULL,
    tool_use_id text NOT NULL,
    PRIMARY KEY (decision_id, version),
    FOREIGN KEY (decision_id, version) REFERENCES decision_versions (decision_id, version)
  ) STRICT`,

  sql`CREATE TRIGGER decision_versions_no_update BEFORE UPDATE ON decision_versions
    BEGIN SELECT RAISE(ABORT, 'decision_versions is append-only'); END`,

  sql`CREATE TRIGGER decision_versions_no_delete BEFORE DELETE ON decision_versions
    BEGIN SELECT RAISE(ABORT, 'decision_versions is append-only'); END`,

  sql`CREATE TRIGGER version_sources_no_update BEFORE UPDATE ON version_sources
    BEGIN SELECT RAISE(ABORT, 'version_sources is append-only'); END`,

  sql`CREATE TRIGGER version_sources_no_delete BEFORE DELETE ON version_sources
    BEGIN SELECT RAISE(ABORT, 'version_sources is append-only'); END`,

  // INSERT OR REPLACE deletes the row it replaces without firing a delete trigger, unless the
  // connection turns recursive_triggers on, so these refuse the insert before it replaces anything.
  sql`CREATE TRIGGER decision_versions_no_replace BEFORE INSERT ON decision_versions
    WHEN EXISTS (
      SELECT 1 FROM decision_versions
      WHERE (decision_id = NEW.decision_id AND version = NEW.version)
        OR request_hash = NEW.request_hash
    )
    BEGIN SELECT RAISE(ABORT, 'decision_versions is append-only'); END`,

  sql`CREATE TRIGGER version_sources_no_replace BEFORE INSERT ON version_sources
    WHEN EXISTS (
      SELECT 1 FROM version_sources
      WHERE decision_id = NEW.decision_id AND version = NEW.version
    )
    BEGIN SELECT RAISE(ABORT, 'version_sources is append-only'); END`,

  sql`CREATE TRIGGER decision_versions_no_gaps BEFORE INSERT ON decision_versions
    WHEN NEW.version <> COALESCE(
      (SELECT MAX(version) FROM decision_versions WHERE decision_id = NEW.decision_id), 0
    ) + 1
    BEGIN SELECT RAISE(ABORT, 'versions start at 1 and have no gaps'); END`,
];

export const decisionsMigration: Migration = {
  up: async (db: Kysely<unknown>) => {
    for (const statement of statements) {
      await statement.execute(db);
    }
  },
};
