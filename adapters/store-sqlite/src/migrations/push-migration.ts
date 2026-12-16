import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { Migration } from 'kysely/migration';

// The push log: a row for each check and each decision it matched, a cursor for each session and
// transcript, and the times a session started. Times are ms since the epoch and offsets are bytes.
// A decision ID has no foreign key, and the log keeps no copy of the text it checked.
const statements = [
  // A prompt check with no transcript has no path and no range. `prompt_offset` is where the owner's
  // message goes in, on a prompt check with a transcript.
  sql`CREATE TABLE push_checks (
    id text NOT NULL PRIMARY KEY,
    session_id text NOT NULL,
    cwd text NOT NULL,
    moment text NOT NULL CHECK (moment IN ('prompt', 'tool')),
    transcript_path text,
    from_offset integer CHECK (from_offset >= 0),
    to_offset integer CHECK (to_offset >= from_offset),
    prompt_offset integer CHECK (prompt_offset >= 0),
    at integer NOT NULL,
    CHECK ((transcript_path IS NULL) = (from_offset IS NULL)),
    CHECK ((transcript_path IS NULL) = (to_offset IS NULL)),
    CHECK ((moment = 'prompt' AND transcript_path IS NOT NULL) = (prompt_offset IS NOT NULL))
  ) STRICT`,

  sql`CREATE INDEX push_checks_by_session ON push_checks (session_id, at)`,

  sql`CREATE TABLE push_matches (
    check_id text NOT NULL REFERENCES push_checks (id),
    decision_id text NOT NULL,
    version integer NOT NULL CHECK (version >= 1),
    phrase text NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('prepared', 'pushed', 'already-pushed', 'over-cap')),
    PRIMARY KEY (check_id, decision_id)
  ) STRICT`,

  sql`CREATE INDEX push_matches_by_decision ON push_matches (decision_id)`,

  sql`CREATE TABLE push_cursors (
    session_id text NOT NULL,
    transcript_path text NOT NULL,
    "offset" integer NOT NULL CHECK ("offset" >= 0),
    PRIMARY KEY (session_id, transcript_path)
  ) STRICT`,

  // A start comes after every check up to the rowid `after_check`, the last check row when it was
  // marked. The rowids of push_checks only grow, as no check row is ever deleted.
  sql`CREATE TABLE push_session_starts (
    session_id text NOT NULL,
    at integer NOT NULL,
    after_check integer NOT NULL CHECK (after_check >= 0)
  ) STRICT`,

  sql`CREATE INDEX push_session_starts_by_session ON push_session_starts (session_id, at)`,
];

export const pushMigration: Migration = {
  up: async (db: Kysely<unknown>) => {
    for (const statement of statements) {
      await statement.execute(db);
    }
  },
};
