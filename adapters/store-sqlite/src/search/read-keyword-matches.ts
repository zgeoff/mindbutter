import type { KeywordMatch } from '@mindbutter/decisions';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';
import { buildKeywordQuery } from './build-keyword-query.ts';

const rowsSchema = z.array(z.object({ decision_id: z.string(), snippet: z.string() }));

// Each decision among `decisionIDs` that has a word of the query, best BM25 first, with a snippet
// of at most 24 words around the match. FTS5 holds each decision's latest version.
export async function readKeywordMatches(
  db: Kysely<StoreTables>,
  query: string,
  decisionIDs: readonly string[],
): Promise<KeywordMatch[]> {
  const match = buildKeywordQuery(query);

  if (match === null || decisionIDs.length === 0) {
    return [];
  }

  const result = await sql`
    SELECT decision_id, snippet(decision_search, -1, '', '', '…', 24) AS snippet
    FROM decision_search
    WHERE decision_search MATCH ${match}
      AND decision_id IN (SELECT value FROM json_each(${JSON.stringify(decisionIDs)}))
    ORDER BY rank
  `.execute(db);

  return rowsSchema
    .parse(result.rows)
    .map((row) => ({ decisionID: row.decision_id, snippet: row.snippet }));
}
