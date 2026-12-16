import type { DecisionsDeps, SearchInput, SearchResult } from '../types.ts';
import { collectKeywordHits } from './collect-keyword-hits.ts';
import { readPlace } from './read-place.ts';

const DEFAULT_LIMIT = 10;

// Searches by keywords only; ranking by meaning comes with the search part.
export async function readSearch(deps: DecisionsDeps, input: SearchInput): Promise<SearchResult> {
  const place = await readPlace(deps, input.place);
  const latest = await deps.store.readSnapshot((snapshot) => snapshot.readLatest());

  const hits = collectKeywordHits(latest, {
    query: input.query,
    place,
    limit: input.limit ?? DEFAULT_LIMIT,
    states: input.states,
  });

  return { searchMode: 'keyword', unencoded: 0, hits };
}
