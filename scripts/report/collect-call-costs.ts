import type { ModelCall } from '../../mods/mindbutter/hooks/types.ts';
import { priceUsage } from './price-usage.ts';
import type { CostRow, Run } from './types.ts';

// What the mod's own model calls cost in a session, one row per model and job.
export function collectCallCosts(sessionID: string, runs: readonly Run[]): CostRow[] {
  const rows = new Map<string, CostRow>();

  for (const call of runs.flatMap((run) => run.result?.modelCalls ?? [])) {
    const key = JSON.stringify([call.model, call.job]);
    const known = rows.get(key);
    const cost = buildCallCost(call);

    rows.set(key, {
      sessionID,
      model: call.model,
      job: call.job,
      calls: (known?.calls ?? 0) + cost.calls,
      inputTokens: (known?.inputTokens ?? 0) + cost.inputTokens,
      outputTokens: (known?.outputTokens ?? 0) + cost.outputTokens,
      cacheReadTokens: (known?.cacheReadTokens ?? 0) + cost.cacheReadTokens,
      cacheWriteTokens: (known?.cacheWriteTokens ?? 0) + cost.cacheWriteTokens,
      usd: cost.usd === null || known?.usd === null ? null : (known?.usd ?? 0) + cost.usd,
      unpricedCalls: (known?.unpricedCalls ?? 0) + cost.unpricedCalls,
    });
  }

  return [...rows.values()];
}

function buildCallCost(call: ModelCall): Omit<CostRow, 'job' | 'model' | 'sessionID'> {
  // the entry stands for many requests, billed in dollars
  if (call.job === 'relevance') {
    return {
      calls: call.requests,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      usd: call.usd,
      unpricedCalls: call.unpricedRequests,
    };
  }

  const promptTokens = call.inputTokens + call.cacheReadTokens + call.cacheWriteTokens;
  const usd = priceUsage(call.model, call, promptTokens);

  return {
    calls: 1,
    inputTokens: call.inputTokens,
    outputTokens: call.outputTokens,
    cacheReadTokens: call.cacheReadTokens,
    cacheWriteTokens: call.cacheWriteTokens,
    usd,
    unpricedCalls: usd === null ? 1 : 0,
  };
}
