import type { Logger } from '@logtape/logtape';
import type { DecisionStore } from '@mindbutter/decisions';
import { readTriggerMatches } from '@mindbutter/push';
import type { LoggedCheck, PushStore } from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { StoreTables } from '../types.ts';
import { buildStemTokenizer } from './build-stem-tokenizer.ts';
import { readChecks } from './read-checks.ts';
import { readHistory } from './read-history.ts';

// Builds the PushStore on the database of the DecisionStore: its log tables, and its matching over
// the decisions that the DecisionStore reads. A write runs BEGIN IMMEDIATE on the connection it
// holds, as the DecisionStore does.
export function buildPushStore(
  db: Kysely<StoreTables>,
  decisions: Pick<DecisionStore, 'readSnapshot'>,
  logger: Logger,
): PushStore {
  const tokenizer = buildStemTokenizer(db);

  return {
    matchTriggers: (texts, where, alsoDecisionIDs) =>
      readTriggerMatches(decisions, tokenizer, { texts, where, alsoDecisionIDs }),
    readCursor: async (sessionID, transcriptPath) => {
      const row = await db
        .selectFrom('push_cursors')
        .select('offset')
        .where('session_id', '=', sessionID)
        .where('transcript_path', '=', transcriptPath)
        .executeTakeFirst();

      return row?.offset ?? 0;
    },
    readHistory: (sessionID, nowMs) => readHistory(db, sessionID, nowMs),
    commitCheck: (check, expectedCursor) => commitCheck(db, logger, check, expectedCursor),
    markDelivered: (checkID) => markDelivered(db, logger, checkID),
    markSessionStart: async (sessionID, atMs) => {
      await db
        .insertInto('push_session_starts')
        .values({ session_id: sessionID, at: atMs })
        .execute();
    },
    readChecks: (query) => readChecks(db, query),
  };
}

function commitCheck(
  db: Kysely<StoreTables>,
  logger: Logger,
  check: LoggedCheck,
  expectedCursor: number,
) {
  return db.connection().execute(async (connection) => {
    await sql`BEGIN IMMEDIATE`.execute(connection);

    try {
      const held = await connection
        .selectFrom('push_cursors')
        .select('offset')
        .where('session_id', '=', check.sessionID)
        .where('transcript_path', '=', check.transcriptPath)
        .executeTakeFirst();

      if ((held?.offset ?? 0) !== expectedCursor) {
        await sql`ROLLBACK`.execute(connection);

        logger.info('The push log refused check {checkID}: its cursor moved.', {
          checkID: check.checkID,
        });

        return { kind: 'cursor-moved' } as const;
      }

      await connection
        .insertInto('push_checks')
        .values({
          id: check.checkID,
          session_id: check.sessionID,
          cwd: check.cwd,
          moment: check.moment,
          transcript_path: check.transcriptPath,
          from_offset: check.from,
          to_offset: check.to,
          at: check.atMs,
        })
        .execute();

      if (check.matches.length > 0) {
        await connection
          .insertInto('push_matches')
          .values(
            check.matches.map((match) => ({
              check_id: check.checkID,
              decision_id: match.decisionID,
              version: match.version,
              phrase: match.phrase,
              outcome: match.outcome,
            })),
          )
          .execute();
      }

      await connection
        .insertInto('push_cursors')
        .values({
          session_id: check.sessionID,
          transcript_path: check.transcriptPath,
          offset: check.to,
        })
        .onConflict((conflict) =>
          conflict.columns(['session_id', 'transcript_path']).doUpdateSet({ offset: check.to }),
        )
        .execute();

      await sql`COMMIT`.execute(connection);

      logger.info('The push log wrote check {checkID} with {matchCount} matches.', {
        checkID: check.checkID,
        matchCount: check.matches.length,
      });

      return { kind: 'committed' } as const;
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
