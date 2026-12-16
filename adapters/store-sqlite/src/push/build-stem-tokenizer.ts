import type { Tokenizer } from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';

// Tokenizes with FTS5's porter tokenizer, so "entries" and "entry" are one word. It puts the texts
// in a temp FTS5 table and reads each text's stemmed words, in order, from the table's fts5vocab
// view. It remembers each phrase it has stemmed.
export function buildStemTokenizer(db: Kysely<StoreTables>): Tokenizer {
  const phrases = new Map<string, string[]>();

  return {
    tokenizeTexts: (texts) => stem(db, texts),
    tokenizePhrases: async (wanted) => {
      const unknown = [...new Set(wanted)].filter((phrase) => !phrases.has(phrase));

      const stemmed = await stem(db, unknown);

      for (const [index, phrase] of unknown.entries()) {
        phrases.set(phrase, stemmed[index] ?? []);
      }

      return wanted.map((phrase) => phrases.get(phrase) ?? []);
    },
  };
}

const tokenRowsSchema = z.array(
  z.object({ doc: z.number(), term: z.string(), offset: z.number() }),
);

// Rows of one INSERT, which stay under SQLite's limit on the variables of a statement.
const INSERT_CHUNK = 400;

function stem(db: Kysely<StoreTables>, texts: readonly string[]): Promise<string[][]> {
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
