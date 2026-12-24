import { priceUsage } from './price-usage.ts';
import type { CostRow, ModelRequest, Run } from './types.ts';

// The cost of carrying each list handed back: its tokens, read from cache on each model request
// after its compaction ends and before the next one starts, one row per model.
export function collectCarryCosts(
  sessionID: string,
  runs: readonly Run[],
  requests: readonly ModelRequest[],
): CostRow[] {
  // a precompute installs nothing and a skip changes nothing; a run with no result may have
  // compacted without the list, so it ends the one before it
  const boundaries = runs
    .filter((run) => run.trigger !== 'precompute' && run.result?.outcome !== 'skipped')
    .map((run) => ({
      startedAtMs: Date.parse(run.startedAt),
      listedAtMs: Date.parse(run.result?.at ?? run.startedAt),
      tokens: Math.round((run.result?.listCharacters ?? 0) / 4),
    }))
    .toSorted((left, right) => left.startedAtMs - right.startedAtMs);

  const rows = new Map<string, CostRow>();

  for (const request of requests) {
    // a compaction that has started has dropped the earlier list, and adds its own when it ends
    const latest = boundaries.findLast((boundary) => boundary.startedAtMs <= request.atMs);
    const tokens = latest !== undefined && latest.listedAtMs < request.atMs ? latest.tokens : 0;

    if (tokens === 0) {
      continue;
    }

    const carried = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: tokens,
      cacheWriteTokens: 0,
    };

    const usd = priceUsage(request.model, carried, request.promptTokens);
    const known = rows.get(request.model);

    rows.set(request.model, {
      sessionID,
      model: request.model,
      job: 'carried-list',
      calls: (known?.calls ?? 0) + 1,
      ...carried,
      cacheReadTokens: (known?.cacheReadTokens ?? 0) + tokens,
      usd: usd === null || known?.usd === null ? null : (known?.usd ?? 0) + usd,
      unpricedCalls: (known?.unpricedCalls ?? 0) + (usd === null ? 1 : 0),
    });
  }

  return [...rows.values()];
}
