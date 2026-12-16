import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { StoreTables } from '../types.ts';

// The `pushed` and `prepared` matches of the session's checks committed after its last start,
// newest first.
export async function readMatchesSinceStart(db: Kysely<StoreTables>, sessionID: string) {
  const start = await db
    .selectFrom('push_session_starts')
    .select('after_check')
    .where('session_id', '=', sessionID)
    .orderBy(sql`rowid`, 'desc')
    .limit(1)
    .executeTakeFirst();

  return db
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
    .where(sql`push_checks.rowid`, '>', start?.after_check ?? 0)
    .where('push_matches.outcome', 'in', ['pushed', 'prepared'])
    .orderBy('push_checks.at', 'desc')
    .orderBy(sql`push_checks.rowid`, 'desc')
    .execute();
}
