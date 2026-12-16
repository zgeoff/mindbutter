import type { DecisionsDeps, ListInput, ListResult } from '../types.ts';
import { collectSummaries } from './collect-summaries.ts';
import { readPlace } from './read-place.ts';

// Lists decisions from the latest versions, all read in one snapshot.
export async function listDecisions(deps: DecisionsDeps, input: ListInput): Promise<ListResult> {
  const place = input.place === undefined ? null : await readPlace(deps, input.place);

  const latest = await deps.store.readSnapshot((snapshot) => snapshot.readLatest());

  const placed = collectSummaries(latest, {
    place,
    holds: input.holds,
    states: input.states,
    since: input.since,
  });

  return { decisions: placed.map((entry) => entry.summary) };
}
