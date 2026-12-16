import type { PhraseSpan } from '@mindbutter/push';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';
import { writeTokenTexts } from './write-token-texts.ts';

const highlightRowsSchema = z.array(z.object({ rowid: z.number(), marked: z.string() }));

// Private-use characters, which a transcript is unlikely to hold, mark the match.
const OPEN = '';
const CLOSE = '';

// Where the phrase first matches in the first text that holds it, found by an FTS5 phrase query on
// the temp table that tokenizes the texts, so it agrees with the matcher. FTS5's highlight() marks
// the match, and the marks give its place.
export function readPhraseSpan(
  db: Kysely<StoreTables>,
  texts: readonly string[],
  phrase: string,
): Promise<PhraseSpan | null> {
  if (texts.length === 0) {
    return Promise.resolve(null);
  }

  return db.connection().execute(async (connection) => {
    await writeTokenTexts(connection, texts);

    // A phrase in double quotes is a phrase query, with each quote inside doubled. A phrase with no
    // words matches nothing.
    const query = `"${phrase.replaceAll('"', '""')}"`;

    const result = await sql`
      SELECT rowid, highlight(push_tokens, 0, ${OPEN}, ${CLOSE}) AS marked
      FROM temp.push_tokens WHERE push_tokens MATCH ${query} ORDER BY rowid LIMIT 1
    `.execute(connection);

    await sql`DELETE FROM temp.push_tokens`.execute(connection);

    const [row] = highlightRowsSchema.parse(result.rows);

    if (row === undefined) {
      return null;
    }

    const start = row.marked.indexOf(OPEN);
    const end = row.marked.indexOf(CLOSE, start) - OPEN.length;

    return start === -1 || end < start ? null : { textIndex: row.rowid - 1, start, end };
  });
}
