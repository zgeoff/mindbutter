import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { latestRowsSchema, parseLatestRow } from './rows/parse-latest-row.ts';
import type { StoreTables } from './types.ts';

// The newest version of each decision that gained a version row after the row `afterRowID`, with
// its version 1's writtenAt. 0 reads every decision. The rows of decision_versions are never
// deleted, so their rowids only grow.
export async function readLatestVersions(db: Kysely<StoreTables>, afterRowID: number) {
  const result = await sql`
    SELECT latest.decision_id, latest.version, latest.change, latest.reason, latest.title,
      latest.holds, latest.replaces, latest.triggers, latest.owner_words, latest.where_repo,
      latest.where_branch, latest.where_session_id, latest.agent, latest.cwd, latest.session_id,
      latest.written_at, first.written_at AS recorded_at
    FROM decision_versions AS latest
    JOIN (
      SELECT decision_id, MAX(version) AS version FROM decision_versions
      WHERE decision_id IN (SELECT decision_id FROM decision_versions WHERE rowid > ${afterRowID})
      GROUP BY decision_id
    ) AS top
      ON top.decision_id = latest.decision_id AND top.version = latest.version
    JOIN decision_versions AS first ON first.decision_id = latest.decision_id AND first.version = 1
  `.execute(db);

  return latestRowsSchema.parse(result.rows).map((row) => parseLatestRow(row));
}
