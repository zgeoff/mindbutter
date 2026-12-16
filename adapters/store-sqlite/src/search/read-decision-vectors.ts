import type { DecisionVectors } from '@mindbutter/decisions';
import type { Kysely } from 'kysely';
import type { StoreTables } from '../types.ts';

// Every stored vector, grouped by decision, a vector for each chunk in chunk order.
export async function readDecisionVectors(db: Kysely<StoreTables>): Promise<DecisionVectors[]> {
  const rows = await db
    .selectFrom('decision_vectors')
    .selectAll()
    .orderBy('decision_id')
    .orderBy('chunk')
    .execute();

  const grouped = new Map<string, { version: number; vectors: Int8Array[] }>();

  for (const row of rows) {
    const held = grouped.get(row.decision_id) ?? { version: row.version, vectors: [] };

    held.vectors.push(new Int8Array(row.vector));
    grouped.set(row.decision_id, held);
  }

  return [...grouped].map(([decisionID, held]) => ({
    decisionID,
    version: held.version,
    vectors: held.vectors,
  }));
}
