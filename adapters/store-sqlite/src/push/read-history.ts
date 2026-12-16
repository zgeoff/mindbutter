import type { PreparedMatch, PushHistory } from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { StoreTables } from '../types.ts';

// A match left `prepared` counts toward a re-push for this long.
const PREPARED_WINDOW_MS = 10 * 60 * 1000;

// What the log holds about a session since its last start: the versions reported as printed, and
// the matches left `prepared` in the last 10 minutes whose decision version no later check printed,
// one for each decision, the newest first. A check in the millisecond of the start counts as after it.
export async function readHistory(
  db: Kysely<StoreTables>,
  sessionID: string,
  nowMs: number,
): Promise<PushHistory> {
  const start = await db
    .selectFrom('push_session_starts')
    .select((builder) => builder.fn.max('at').as('at'))
    .where('session_id', '=', sessionID)
    .executeTakeFirst();

  const lastStartMs = start?.at ?? -1;

  const rows = await db
    .selectFrom('push_matches')
    .innerJoin('push_checks', 'push_checks.id', 'push_matches.check_id')
    .select([
      'push_matches.decision_id',
      'push_matches.version',
      'push_matches.phrase',
      'push_matches.outcome',
      'push_checks.at',
    ])
    .where('push_checks.session_id', '=', sessionID)
    .where('push_checks.at', '>=', lastStartMs)
    .where('push_matches.outcome', 'in', ['pushed', 'prepared'])
    .orderBy('push_checks.at', 'desc')
    .orderBy(sql`push_checks.rowid`, 'desc')
    .execute();

  const delivered = new Map<string, { decisionID: string; version: number }>();

  for (const row of rows) {
    if (row.outcome === 'pushed') {
      delivered.set(`${row.decision_id}@${row.version}`, {
        decisionID: row.decision_id,
        version: row.version,
      });
    }
  }

  const prepared = new Map<string, PreparedMatch>();

  for (const row of rows) {
    const isFresh = row.at >= nowMs - PREPARED_WINDOW_MS;

    if (
      row.outcome === 'prepared' &&
      isFresh &&
      !delivered.has(`${row.decision_id}@${row.version}`) &&
      !prepared.has(row.decision_id)
    ) {
      prepared.set(row.decision_id, {
        decisionID: row.decision_id,
        version: row.version,
        phrase: row.phrase,
      });
    }
  }

  return { delivered: [...delivered.values()], prepared: [...prepared.values()] };
}
