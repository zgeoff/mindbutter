import type { Logger } from '@logtape/logtape';
import type { DecisionStore } from '@mindbutter/decisions';
import { buildTriggerIndex, readDecisionTexts } from '@mindbutter/push';
import type {
  CommitGuard,
  CommitResult,
  LoggedCheck,
  LoggedMatch,
  PushStore,
} from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import { readLatestVersions } from '../read-latest-versions.ts';
import type { StoreTables } from '../types.ts';
import { buildVersionKey } from './build-version-key.ts';
import { readChecks } from './read-checks.ts';
import { readHistory } from './read-history.ts';
import { readMatchesSinceStart } from './read-matches-since-start.ts';
import { readPhraseSpan } from './read-phrase-span.ts';
import { readSelfWrittenVersions } from './read-self-written-versions.ts';
import { readStems } from './read-stems.ts';

export interface SQLitePushStore {
  readonly pushStore: PushStore;

  // Takes in every decision version written since the last refresh, and stems each new phrase.
  readonly refreshTriggers: () => Promise<void>;
}

// The PushStore on the database of the DecisionStore. It keeps the stemmed trigger phrases in
// memory and takes in any version written since before each match, another connection's included.
// A write runs BEGIN IMMEDIATE on the connection it holds, as the DecisionStore does.
export function createPushStore(
  db: Kysely<StoreTables>,
  decisions: Pick<DecisionStore, 'readSnapshot'>,
  logger: Logger,
): SQLitePushStore {
  const triggers = buildTriggerIndex((texts) => readStems(db, texts));
  let seenRowID = 0;
  let refreshing: Promise<void> = Promise.resolve();

  // One refresh at a time, so two never take in the same rows.
  const refreshAfter = async (previous: Promise<void>): Promise<void> => {
    try {
      await previous;
    } catch {
      // The refresh that failed has thrown to its own caller.
    }

    const read = await readWrittenSince(db, seenRowID);

    if (read.lastRowID > seenRowID) {
      await triggers.update(read.latest);

      seenRowID = read.lastRowID;
    }
  };

  const refreshTriggers = (): Promise<void> => {
    refreshing = refreshAfter(refreshing);

    return refreshing;
  };

  const pushStore: PushStore = {
    // Untimed in tests: 10,000 seeded decisions grow a test past the unit lane's 100 MiB. By hand,
    // a check took 18 ms cold, 10 ms warm and 54 ms when all matched, under the 200 ms limit.
    matchTriggers: async (texts, where, alsoDecisionIDs) => {
      await refreshTriggers();

      return triggers.match(texts, where, alsoDecisionIDs);
    },
    readDecisionTexts: async (versions) => {
      await refreshTriggers();

      return readDecisionTexts(
        decisions,
        versions.filter((version) => triggers.isCurrent(version.decisionID, version.version)),
      );
    },
    readPhraseSpan: (texts, phrase) => readPhraseSpan(db, texts, phrase),
    readCursor: async (sessionID, transcriptPath) => {
      const row = await db
        .selectFrom('push_cursors')
        .select('offset')
        .where('session_id', '=', sessionID)
        .where('transcript_path', '=', transcriptPath)
        .executeTakeFirst();

      return row?.offset ?? 0;
    },
    readHistory: (sessionID, preparedSinceMs) => readHistory(db, sessionID, preparedSinceMs),
    commitCheck: (check, guard) => commitCheck(db, logger, check, guard),
    markDelivered: (checkID) => markDelivered(db, logger, checkID),
    markSessionStart: async (sessionID, atMs) => {
      await sql`
        INSERT INTO push_session_starts (session_id, at, after_check)
        SELECT ${sessionID}, ${atMs}, COALESCE(MAX(rowid), 0) FROM push_checks
      `.execute(db);
    },
    readChecks: (query) => readChecks(db, query),
  };

  return { pushStore, refreshTriggers };
}

const lastRowSchema = z.array(z.object({ last: z.number().nullable() }));

// The newest version of each decision written after the row `afterRowID`, and the last row, in one
// snapshot.
function readWrittenSince(db: Kysely<StoreTables>, afterRowID: number) {
  return db.connection().execute(async (connection) => {
    await sql`BEGIN`.execute(connection);

    try {
      const top = await sql`SELECT MAX(rowid) AS last FROM decision_versions`.execute(connection);

      const lastRowID = lastRowSchema.parse(top.rows)[0]?.last ?? 0;
      const latest = lastRowID > afterRowID ? await readLatestVersions(connection, afterRowID) : [];

      await sql`COMMIT`.execute(connection);

      return { lastRowID, latest };
    } catch (error) {
      await sql`ROLLBACK`.execute(connection);

      throw error;
    }
  });
}

function commitCheck(
  db: Kysely<StoreTables>,
  logger: Logger,
  check: LoggedCheck,
  guard: CommitGuard,
): Promise<CommitResult> {
  return db.connection().execute(async (connection) => {
    await sql`BEGIN IMMEDIATE`.execute(connection);

    try {
      const held =
        check.source === null
          ? undefined
          : await connection
              .selectFrom('push_cursors')
              .select('offset')
              .where('session_id', '=', check.sessionID)
              .where('transcript_path', '=', check.source.transcriptPath)
              .executeTakeFirst();

      if (check.source !== null && (held?.offset ?? 0) !== guard.expectedCursor) {
        await sql`ROLLBACK`.execute(connection);

        logger.info('The push log refused check {checkID}: its cursor moved.', {
          checkID: check.checkID,
        });

        return { kind: 'cursor-moved' } as const;
      }

      const sinceStart = await readMatchesSinceStart(connection, check.sessionID);

      // A version the session wrote since the history read is taken too.
      const written = await readSelfWrittenVersions(connection, check.sessionID);

      const selfWritten = new Set(
        written.map((entry) => buildVersionKey(entry.decisionID, entry.version)),
      );

      const taken = collectTakenKeys(sinceStart, guard.inFlightSinceMs).union(selfWritten);

      const matches = check.matches.map((match): LoggedMatch =>
        match.outcome === 'prepared' && taken.has(buildVersionKey(match.decisionID, match.version))
          ? { ...match, outcome: 'already-pushed' }
          : match,
      );

      await connection
        .insertInto('push_checks')
        .values({
          id: check.checkID,
          session_id: check.sessionID,
          cwd: check.cwd,
          moment: check.moment,
          transcript_path: check.source?.transcriptPath ?? null,
          from_offset: check.source?.from ?? null,
          to_offset: check.source?.to ?? null,
          prompt_offset: check.promptAt,
          at: check.atMs,
        })
        .execute();

      // One statement for every match, as a check over many decisions can log thousands.
      await sql`
        INSERT INTO push_matches (check_id, decision_id, version, phrase, outcome)
        SELECT ${check.checkID}, value ->> '$[0]', value ->> '$[1]', value ->> '$[2]', value ->> '$[3]'
        FROM json_each(${JSON.stringify(
          matches.map((match) => [match.decisionID, match.version, match.phrase, match.outcome]),
        )})
      `.execute(connection);

      if (check.source !== null) {
        const offset = check.source.to;

        await connection
          .insertInto('push_cursors')
          .values({
            session_id: check.sessionID,
            transcript_path: check.source.transcriptPath,
            offset,
          })
          .onConflict((conflict) =>
            conflict.columns(['session_id', 'transcript_path']).doUpdateSet({ offset }),
          )
          .execute();
      }

      await sql`COMMIT`.execute(connection);

      logger.info('The push log wrote check {checkID} with {matchCount} matches.', {
        checkID: check.checkID,
        matchCount: matches.length,
      });

      return { kind: 'committed', matches };
    } catch (error) {
      logger.error('The push log rolled back check {checkID}: {error}', {
        checkID: check.checkID,
        error,
      });

      await sql`ROLLBACK`.execute(connection);

      throw error;
    }
  });
}

// The versions a check of the session delivered, or prepared at or after `inFlightSinceMs`.
function collectTakenKeys(
  rows: readonly { decision_id: string; version: number; outcome: string; at: number }[],
  inFlightSinceMs: number,
): Set<string> {
  return new Set(
    rows
      .filter(
        (row) =>
          row.outcome === 'pushed' || (row.outcome === 'prepared' && row.at >= inFlightSinceMs),
      )
      .map((row) => buildVersionKey(row.decision_id, row.version)),
  );
}

async function markDelivered(db: Kysely<StoreTables>, logger: Logger, checkID: string) {
  const updated = await db
    .updateTable('push_matches')
    .set({ outcome: 'pushed' })
    .where('check_id', '=', checkID)
    .where('outcome', '=', 'prepared')
    .executeTakeFirst();

  if (updated.numUpdatedRows > 0n) {
    logger.info('The push log marked check {checkID} delivered.', { checkID });
  }
}
