import { collectMergedRanking } from '../search/collect-merged-ranking.ts';
import { readVectorRanking } from '../search/read-vector-ranking.ts';
import type { VectorRanking } from '../search/read-vector-ranking.ts';
import { readVectorSnippets } from '../search/read-vector-snippets.ts';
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

  // The state, the version and the keyword matches of each decision come from one snapshot, so a
  // write that lands during the search can't pair one version's state with another's snippet.
  const read = await deps.store.readSnapshot(async (held) => {
    const latest = await held.readLatest();

    const summaries = new Map(
      collectSummaries(latest, { place: null, states: input.states }).map((entry) => [
        entry.summary.decisionID,
        entry.summary,
      ]),
    );

    const keywords = await held.readKeywordMatches(input.query, [...summaries.keys()]);

    return { latest, summaries, keywords };
  });

  const candidates = read.latest.filter((version) => read.summaries.has(version.decisionID));

  const vectors: VectorRanking | null =
    deps.semantic === undefined
      ? null
      : await readVectorRanking(deps, deps.semantic, { query: input.query, candidates });

  const vectorMatches = vectors?.kind === 'ranked' ? vectors.ranking : [];

  const merged = collectMergedRanking([
    read.keywords.map((match) => match.decisionID),
    vectorMatches.map((match) => match.decisionID),
  ]).slice(0, input.limit ?? DEFAULT_LIMIT);

  const versions = new Map(read.latest.map((version) => [version.decisionID, version]));
  const snippets = new Map(read.keywords.map((match) => [match.decisionID, match.snippet]));

  const unsnippeted = merged.filter((decisionID) => !snippets.has(decisionID));

  if (deps.semantic !== undefined) {
    const found = await readVectorSnippets(deps, deps.semantic, {
      decisionIDs: unsnippeted,
      matches: vectorMatches,
      latest: versions,
    });

    for (const [decisionID, snippet] of found) {
      snippets.set(decisionID, snippet);
    }
  }

  const hits = merged.flatMap((decisionID): SearchHit[] => {
    const summary = read.summaries.get(decisionID);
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
