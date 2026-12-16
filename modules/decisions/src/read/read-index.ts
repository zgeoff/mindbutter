import type { DecisionsDeps, IndexResult, Place } from '../types.ts';
import { buildIndex } from './build-index.ts';
import { collectSummaries } from './collect-summaries.ts';
import { readPlace } from './read-place.ts';

// Reads the decisions that hold at the place and builds their index.
export async function readIndex(deps: DecisionsDeps, place: Place): Promise<IndexResult> {
  const where = await readPlace(deps, place);
  const latest = await deps.store.readSnapshot((snapshot) => snapshot.readLatest());

  const placed = collectSummaries(latest, { place: where }).flatMap((entry) =>
    entry.rung === null ? [] : [{ summary: entry.summary, rung: entry.rung }],
  );

  return buildIndex(place, where, placed);
}
