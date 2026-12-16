import type { DecisionID, DecisionsDeps, LatestVersion, SemanticSearch } from '../types.ts';
import { buildVectorSnippet } from './build-vector-snippet.ts';
import type { VectorMatch } from './collect-vector-matches.ts';

interface VectorSnippets {
  readonly decisionIDs: readonly DecisionID[];
  readonly matches: readonly VectorMatch[];
  readonly latest: ReadonlyMap<DecisionID, LatestVersion>;
}

// The snippet of each decision that only meaning found: the chunk of its text that matched. A
// decision whose text has moved on to a newer version than the one ranked gets none.
export async function readVectorSnippets(
  deps: DecisionsDeps,
  semantic: SemanticSearch,
  snippets: VectorSnippets,
): Promise<Map<DecisionID, string>> {
  const chunks = new Map(snippets.matches.map((match) => [match.decisionID, match.chunk]));
  const found = new Map<DecisionID, string>();

  for (const entry of await deps.store.readTexts(snippets.decisionIDs)) {
    const version = snippets.latest.get(entry.decisionID);

    if (version?.version === entry.version) {
      const pieces = semantic.encoder.splitText(entry.text);

      const chunk = (pieces.length === 0 ? [entry.text] : pieces)[
        chunks.get(entry.decisionID) ?? 0
      ];

      found.set(entry.decisionID, buildVectorSnippet(chunk ?? entry.text, version.title));
    }
  }

  return found;
}
