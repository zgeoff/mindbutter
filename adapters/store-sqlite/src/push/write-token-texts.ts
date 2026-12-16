import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { StoreTables } from '../types.ts';

// Rows of one INSERT, which stay under SQLite's limit on the variables of a statement.
const INSERT_CHUNK = 400;

// Puts the texts in the connection's temp FTS5 table, which tokenizes them as the matcher does:
// lower-cased and stemmed with the porter tokenizer, so "entries" and "entry" are one word. Text i
// gets rowid i + 1. The table and its fts5vocab view, temp.push_terms, are made on first use.
export async function writeTokenTexts(
  connection: Kysely<StoreTables>,
  texts: readonly string[],
): Promise<void> {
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
}
