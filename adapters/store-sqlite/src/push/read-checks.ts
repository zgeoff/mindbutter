import type { LoggedCheck, LoggedMatch, PushListQuery } from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';

const momentSchema = z.enum(['prompt', 'tool']);
const outcomeSchema = z.enum(['prepared', 'pushed', 'already-pushed', 'over-cap']);

// The checks the query asks for, newest first, each with its matches in the order the check wrote
// them.
export async function readChecks(
  db: Kysely<StoreTables>,
  query: PushListQuery,
): Promise<LoggedCheck[]> {
  let selection = db.selectFrom('push_checks').selectAll();

  if (query.sessionID !== undefined) {
    selection = selection.where('session_id', '=', query.sessionID);
  }

  if (query.sinceMs !== undefined) {
    selection = selection.where('at', '>=', query.sinceMs);
  }

  const decisionID = query.decisionID;

  if (decisionID !== undefined) {
    selection = selection.where('id', 'in', (builder) =>
      builder.selectFrom('push_matches').select('check_id').where('decision_id', '=', decisionID),
    );
  }

  if (query.matchedOnly === true) {
    selection = selection.where('id', 'in', (builder) =>
      builder.selectFrom('push_matches').select('check_id'),
    );
  }

  const checks = await selection
    .orderBy('at', 'desc')
    .orderBy(sql`rowid`, 'desc')
    .limit(query.limit)
    .execute();

  if (checks.length === 0) {
    return [];
  }

  const matchRows = await db
    .selectFrom('push_matches')
    .selectAll()
    .where(
      'check_id',
      'in',
      checks.map((check) => check.id),
    )
    .orderBy(sql`rowid`)
    .execute();

  return checks.map((check) => ({
    checkID: check.id,
    atMs: check.at,
    sessionID: check.session_id,
    cwd: check.cwd,
    moment: momentSchema.parse(check.moment),
    source:
      check.transcript_path === null || check.from_offset === null || check.to_offset === null
        ? null
        : { transcriptPath: check.transcript_path, from: check.from_offset, to: check.to_offset },
    promptAt: check.prompt_offset,
    matches: matchRows
      .filter((row) => row.check_id === check.id)
      .map((row): LoggedMatch => ({
        decisionID: row.decision_id,
        version: row.version,
        phrase: row.phrase,
        outcome: outcomeSchema.parse(row.outcome),
      })),
  }));
}
