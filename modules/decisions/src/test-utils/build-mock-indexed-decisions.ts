import type { DecisionSummary, Holds } from '../types.ts';
import { buildMockDecisionSummary } from './build-mock-decision-summary.ts';

// `count` decisions on one rung, each recorded a second after the last, with titles of the given
// length. Their IDs run from `dec_<rung>0000` up.
export function buildMockIndexedDecisions(
  rung: Holds,
  count: number,
  titleLength = 60,
): { summary: DecisionSummary; rung: Holds }[] {
  return Array.from({ length: count }, (_, number) => ({
    summary: buildMockDecisionSummary({
      decisionID: `dec_${rung}${String(number).padStart(4, '0')}`,
      title: 'x'.repeat(titleLength),
      recordedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, number)).toISOString(),
    }),
    rung,
  }));
}
