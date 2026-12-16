import type { PushedVersion } from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';
import { buildVersionKey } from './build-version-key.ts';

const versionRowsSchema = z.array(z.object({ decision_id: z.string(), version: z.number() }));

// The keys of the versions among `versions` that the session wrote since its last start, or ever
// when it has no start. The agent that wrote a version already holds its text.
export async function readSelfWrittenKeys(
  db: Kysely<StoreTables>,
  sessionID: string,
  versions: readonly PushedVersion[],
): Promise<Set<string>> {
  if (versions.length === 0) {
    return new Set();
  }

  const result = await sql`
    SELECT decision_versions.decision_id, decision_versions.version
    FROM json_each(${JSON.stringify(versions.map((entry) => [entry.decisionID, entry.version]))}) AS wanted
    JOIN decision_versions
      ON decision_versions.decision_id = wanted.value ->> '$[0]'
      AND decision_versions.version = wanted.value ->> '$[1]'
    WHERE decision_versions.session_id = ${sessionID}
      AND decision_versions.written_at >= COALESCE(
        (
          SELECT at FROM push_session_starts
          WHERE session_id = ${sessionID}
          ORDER BY rowid DESC
          LIMIT 1
        ),
        0
      )
  `.execute(db);

  return new Set(
    versionRowsSchema
      .parse(result.rows)
      .map((row) => buildVersionKey(row.decision_id, row.version)),
  );
}
