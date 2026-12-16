import type { PushedVersion } from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';

const versionRowsSchema = z.array(z.object({ decision_id: z.string(), version: z.number() }));

// The decision versions the session wrote since its last start, or ever when it has no start. The
// agent that wrote a version already holds its text.
export async function readSelfWrittenVersions(
  db: Kysely<StoreTables>,
  sessionID: string,
): Promise<PushedVersion[]> {
  const result = await sql`
    SELECT decision_id, version FROM decision_versions
    WHERE session_id = ${sessionID}
      AND written_at >= COALESCE(
        (
          SELECT at FROM push_session_starts
          WHERE session_id = ${sessionID}
          ORDER BY rowid DESC
          LIMIT 1
        ),
        0
      )
  `.execute(db);

  return versionRowsSchema
    .parse(result.rows)
    .map((row) => ({ decisionID: row.decision_id, version: row.version }));
}
