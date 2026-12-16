import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import type { StoreTables } from '../types.ts';

// Replaces the decision's vectors when `version` is its latest version, and changes nothing
// otherwise. It takes the write lock first, so a version that lands meanwhile can't be missed.
interface VectorWrite {
  readonly decisionID: string;
  readonly version: number;
  readonly vectors: readonly Int8Array[];
}

export function writeDecisionVectors(db: Kysely<StoreTables>, write: VectorWrite): Promise<void> {
  return db.connection().execute(async (connection) => {
    await sql`BEGIN IMMEDIATE`.execute(connection);

    try {
      const latest = await connection
        .selectFrom('decision_versions')
        .select((builder) => builder.fn.max('version').as('version'))
        .where('decision_id', '=', write.decisionID)
        .executeTakeFirst();

      if (latest?.version === write.version) {
        await connection
          .deleteFrom('decision_vectors')
          .where('decision_id', '=', write.decisionID)
          .execute();

        for (const [chunk, vector] of write.vectors.entries()) {
          await connection
            .insertInto('decision_vectors')
            .values({
              decision_id: write.decisionID,
              chunk,
              version: write.version,
              vector: new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength),
            })
            .execute();
        }
      }

      await sql`COMMIT`.execute(connection);
    } catch (error) {
      await sql`ROLLBACK`.execute(connection);

      throw error;
    }
  });
}
