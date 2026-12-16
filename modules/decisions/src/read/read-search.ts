import { buildVectorSnippet } from '../search/build-vector-snippet.ts';
import { collectMergedRanking } from '../search/collect-merged-ranking.ts';
import { readVectorRanking } from '../search/read-vector-ranking.ts';
import type { VectorRanking } from '../search/read-vector-ranking.ts';
import type { DecisionsDeps, SearchHit, SearchInput, SearchResult } from '../types.ts';
import { collectSummaries } from './collect-summaries.ts';
import { readPlace } from './read-place.ts';
import { rungAt } from './rung-at.ts';

const DEFAULT_LIMIT = 10;

// Ranks the latest version of each decision in the asked states by keywords and by meaning, merges
// the two rankings, and cuts to `limit`. A decision that doesn't hold at the caller's place still
// ranks, with `holdsHere` false.
export async function readSearch(deps: DecisionsDeps, input: SearchInput): Promise<SearchResult> {
  const place = await readPlace(deps, input.place);
  const latest = await deps.store.readSnapshot((snapshot) => snapshot.readLatest());

  const summaries = new Map(
    collectSummaries(latest, { place: null, states: input.states }).map((entry) => [
      entry.summary.decisionID,
      entry.summary,
    ]),
  );

  const candidates = latest.filter((version) => summaries.has(version.decisionID));

  const keywords = await deps.store.readKeywordMatches(input.query, [...summaries.keys()]);

  const vectors: VectorRanking | null =
    deps.semantic === undefined
      ? null
      : await readVectorRanking(deps, deps.semantic, { query: input.query, candidates });

  const merged = collectMergedRanking([
    keywords.map((match) => match.decisionID),
    vectors?.kind === 'ranked' ? vectors.ranking : [],
  ]).slice(0, input.limit ?? DEFAULT_LIMIT);

  const snippets = new Map(keywords.map((match) => [match.decisionID, match.snippet]));

  const unsnippeted = merged.filter((decisionID) => !snippets.has(decisionID));

  for (const entry of await deps.store.readTexts(unsnippeted)) {
    snippets.set(entry.decisionID, buildVectorSnippet(entry.text));
  }

  const versions = new Map(latest.map((version) => [version.decisionID, version]));

  const hits = merged.flatMap((decisionID): SearchHit[] => {
    const summary = summaries.get(decisionID);
    const version = versions.get(decisionID);

    return summary === undefined || version === undefined
      ? []
      : [
          {
            ...summary,
            holdsHere: rungAt(version, place) !== null,
            snippet: snippets.get(decisionID) ?? summary.title,
          },
        ];
  });

  return { searchMode: pickSearchMode(vectors), unencoded: vectors?.unencoded ?? 0, hits };
}

function pickSearchMode(vectors: VectorRanking | null): SearchResult['searchMode'] {
  if (vectors === null) {
    return 'keyword';
  }

  return vectors.kind === 'ranked' ? 'hybrid' : 'keyword-fallback';
}
