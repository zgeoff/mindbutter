import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';

const tokenRowsSchema = z.array(
  z.object({ doc: z.number(), term: z.string(), offset: z.number() }),
);

// Rows of one INSERT, which stay under SQLite's limit on the variables of a statement.
const INSERT_CHUNK = 400;

// Each text's words as FTS5's porter tokenizer gives them, lower-cased and stemmed, so "entries" and
// "entry" are one word. It puts the texts in a temp FTS5 table and reads each text's words, in
// order, from the table's fts5vocab view.
export function readStems(db: Kysely<StoreTables>, texts: readonly string[]): Promise<string[][]> {
  if (texts.length === 0) {
    return Promise.resolve([]);
  }

  // One connection for the whole call, so no other call fills the table while this one reads it.
  return db.connection().execute(async (connection) => {
    await sql`CREATE VIRTUAL TABLE IF NOT EXISTS temp.push_tokens USING fts5(text, tokenize = 'porter unicode61')`.execute(
      connection,
    );

    await sql`CREATE VIRTUAL TABLE IF NOT EXISTS temp.push_terms USING fts5vocab('push_tokens', 'instance')`.execute(
      connection,
    );

    await sql`DELETE FROM temp.push_tokens`.execute(connection);

    for (let start = 0; start < texts.length; start += INSERT_CHUNK) {
      const rows = texts
        .slice(start, start + INSERT_CHUNK)
        .map((text, index) => sql`(${start + index + 1}, ${text})`);

      await sql`INSERT INTO temp.push_tokens (rowid, text) VALUES ${sql.join(rows)}`.execute(
        connection,
      );
    }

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
