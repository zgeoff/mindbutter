import type { PreparedMatch, PushHistory, PushedVersion } from '@mindbutter/push';
import type { Kysely } from 'kysely';
import type { StoreTables } from '../types.ts';
import { buildVersionKey } from './build-version-key.ts';
import { readMatchesSinceStart } from './read-matches-since-start.ts';
import { readSelfWrittenVersions } from './read-self-written-versions.ts';

// The session's history since its last start. Delivered holds the versions printed or that the
// session wrote; prepared holds each decision's newest match at or after `preparedSinceMs` whose
// version isn't delivered. A check is after the start when its row came after the start's.
export async function readHistory(
  db: Kysely<StoreTables>,
  sessionID: string,
  preparedSinceMs: number,
): Promise<PushHistory> {
  const rows = await readMatchesSinceStart(db, sessionID);

  const delivered = new Map<string, PushedVersion>();

  for (const entry of await readSelfWrittenVersions(db, sessionID)) {
    delivered.set(buildVersionKey(entry.decisionID, entry.version), entry);
  }

  for (const row of rows) {
    if (row.outcome === 'pushed') {
      delivered.set(buildVersionKey(row.decision_id, row.version), {
        decisionID: row.decision_id,
        version: row.version,
      });
    }
  }

  const prepared = new Map<string, PreparedMatch>();

  for (const row of rows) {
    if (
      row.outcome === 'prepared' &&
      row.at >= preparedSinceMs &&
      !delivered.has(buildVersionKey(row.decision_id, row.version)) &&
      !prepared.has(row.decision_id)
    ) {
      prepared.set(row.decision_id, {
        decisionID: row.decision_id,
        version: row.version,
        phrase: row.phrase,
        atMs: row.at,
      });
    }
  }

  return { delivered: [...delivered.values()], prepared: [...prepared.values()] };
}
