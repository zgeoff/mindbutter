import { buildDecisionText } from '@mindbutter/decisions';
import type { DecisionText } from '@mindbutter/decisions';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';

const rowsSchema = z.array(
  z.object({
    decision_id: z.string(),
    version: z.number(),
    title: z.string(),
    decision: z.string(),
    why: z.string(),
    rejected: z.string(),
  }),
);

const rejectedSchema = z.array(z.object({ option: z.string(), why: z.string() }));

// The text of the latest version of each decision among `decisionIDs`.
export async function readDecisionTexts(
  db: Kysely<StoreTables>,
  decisionIDs: readonly string[],
): Promise<DecisionText[]> {
  if (decisionIDs.length === 0) {
    return [];
  }

  const result = await sql`
    SELECT v.decision_id, v.version, v.title, v.decision, v.why, v.rejected
    FROM decision_versions AS v
    WHERE v.decision_id IN (SELECT value FROM json_each(${JSON.stringify(decisionIDs)}))
      AND v.version = (
        SELECT MAX(version) FROM decision_versions WHERE decision_id = v.decision_id
      )
  `.execute(db);

  return rowsSchema.parse(result.rows).map((row) => ({
    decisionID: row.decision_id,
    version: row.version,
    text: buildDecisionText({
      title: row.title,
      decision: row.decision,
      why: row.why,
      rejected: rejectedSchema.parse(JSON.parse(row.rejected)),
    }),
  }));
}
