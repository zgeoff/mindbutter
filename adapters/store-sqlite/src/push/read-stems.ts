import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';
import { writeTokenTexts } from './write-token-texts.ts';

const tokenRowsSchema = z.array(
  z.object({ doc: z.number(), term: z.string(), offset: z.number() }),
);

// Each text's words, in order, as the matcher compares them, read from the fts5vocab view of the
// temp table that tokenizes them.
export function readStems(db: Kysely<StoreTables>, texts: readonly string[]): Promise<string[][]> {
  if (texts.length === 0) {
    return Promise.resolve([]);
  }

  // One connection for the whole call, so no other call fills the table while this one reads it.
  return db.connection().execute(async (connection) => {
    await writeTokenTexts(connection, texts);

    const result = await sql`
      SELECT doc, term, "offset" FROM temp.push_terms ORDER BY doc, "offset"
    `.execute(connection);

    await sql`DELETE FROM temp.push_tokens`.execute(connection);

    const words = texts.map((): string[] => []);

    for (const row of tokenRowsSchema.parse(result.rows)) {
      words[row.doc - 1]?.push(row.term);
    }

    return words;
  });
}
