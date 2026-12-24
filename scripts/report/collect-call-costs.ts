import { priceUsage } from './price-usage.ts';
import type { CostRow, Run } from './types.ts';

// What the mod's own model calls cost in a session, one row per model and job.
export function collectCallCosts(sessionID: string, runs: readonly Run[]): CostRow[] {
  const rows = new Map<string, CostRow>();

  for (const call of runs.flatMap((run) => run.result?.modelCalls ?? [])) {
    const key = JSON.stringify([call.model, call.job]);
    const known = rows.get(key);
    const prompt = call.inputTokens + call.cacheReadTokens + call.cacheWriteTokens;
    const usd = priceUsage(call.model, call, prompt);

    rows.set(key, {
      sessionID,
      model: call.model,
      job: call.job,
      calls: (known?.calls ?? 0) + 1,
      inputTokens: (known?.inputTokens ?? 0) + call.inputTokens,
      outputTokens: (known?.outputTokens ?? 0) + call.outputTokens,
      cacheReadTokens: (known?.cacheReadTokens ?? 0) + call.cacheReadTokens,
      cacheWriteTokens: (known?.cacheWriteTokens ?? 0) + call.cacheWriteTokens,
      usd: usd === null || known?.usd === null ? null : (known?.usd ?? 0) + usd,
    });
  }

  return [...rows.values()];
}
