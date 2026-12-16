import type { DecisionsDeps, SearchInput, SearchResult } from '../types.ts';
import { collectKeywordHits } from './collect-keyword-hits.ts';
import { readPlace } from './read-place.ts';

const DEFAULT_LIMIT = 10;

// Searches by keywords only; ranking by meaning comes with the search part.
export async function readSearch(deps: DecisionsDeps, input: SearchInput): Promise<SearchResult> {
  const place = await readPlace(deps, input.place);

  const read = await deps.store.readSnapshot(async (snapshot) => {
    const latestVersions = await snapshot.readLatest();

    const textsByID = new Map<string, string>();

    for (const version of latestVersions) {
      const versions = await snapshot.readDecision(version.decisionID);

      const written = versions.at(-1);

      if (written !== undefined) {
        textsByID.set(version.decisionID, `${written.decision} ${written.why}`);
      }
    }

    return { latest: latestVersions, texts: textsByID };
  });

  const hits = collectKeywordHits(read.latest, {
    query: input.query,
    place,
    limit: input.limit ?? DEFAULT_LIMIT,
    states: input.states,
    texts: read.texts,
  });

  return { searchMode: 'keyword', unencoded: 0, hits };
}
