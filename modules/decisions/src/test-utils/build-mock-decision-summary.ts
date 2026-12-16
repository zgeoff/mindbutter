import type { DecisionSummary } from '../types.ts';
import { buildMockWhere } from './build-mock-where.ts';

export function buildMockDecisionSummary(
  overrides: Partial<DecisionSummary> = {},
): DecisionSummary {
  return {
    decisionID: 'dec_a',
    title: 'A title',
    holds: 'repo',
    where: buildMockWhere(),
    state: 'current',
    version: 1,
    recordedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}
