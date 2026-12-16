import type { DecisionsDeps, LatestVersion, SemanticSearch } from '../types.ts';
import { collectPendingEncodes } from './collect-pending-encodes.ts';
import { collectVectorMatches } from './collect-vector-matches.ts';
import type { VectorMatch } from './collect-vector-matches.ts';
import { toStoredVector } from './to-stored-vector.ts';
import { writeDecisionVectors } from './write-decision-vectors.ts';

const ENCODES_PER_SEARCH = 50;
const ENCODE_BUDGET_MS = 2000;

interface VectorSearch {
  readonly query: string;
  readonly candidates: readonly LatestVersion[];
}

export type VectorRanking =
  | {
      readonly kind: 'ranked';
      readonly ranking: VectorMatch[];
      readonly unencoded: number;
    }
  | { readonly kind: 'fallback'; readonly unencoded: number };

// Encodes the candidates' missing vectors, up to 50 decisions within 2 seconds, then ranks the
// candidates by their similarity to the query. A query that the encoder fails on gives a fallback.
export async function readVectorRanking(
  deps: DecisionsDeps,
  semantic: SemanticSearch,
  search: VectorSearch,
): Promise<VectorRanking> {
  const startedAtMs = deps.clock.now();

  const before = await deps.store.readVectors();

  const pending = collectPendingEncodes(search.candidates, before).slice(0, ENCODES_PER_SEARCH);

  const writes = await writeDecisionVectors(
    deps,
    semantic,
    pending,
    startedAtMs + ENCODE_BUDGET_MS,
  );

  const late = new Set(writes.late);

  // A decision encoded after the deadline keeps its vectors for the next search, but this search
  // ranks it by keywords only and counts it as unencoded.
  const stored = (
    writes.reached.length + writes.late.length === 0 ? before : await deps.store.readVectors()
  ).filter((entry) => !late.has(entry.decisionID));

  const unencoded = collectPendingEncodes(search.candidates, stored).length;

  const queryVector = await encodeQuery(semantic, search.query);

  if (queryVector === null) {
    return { kind: 'fallback', unencoded };
  }

  const ranking = collectVectorMatches(stored, {
    query: queryVector,
    versions: new Map(search.candidates.map((version) => [version.decisionID, version.version])),
  });

  return { kind: 'ranked', ranking, unencoded };
}

async function encodeQuery(semantic: SemanticSearch, query: string): Promise<Int8Array | null> {
  try {
    const [vector] = await semantic.encoder.encode([query], 'query');

    return vector === undefined ? null : toStoredVector(vector);
  } catch (error) {
    semantic.onError(error);

    return null;
  }
}
