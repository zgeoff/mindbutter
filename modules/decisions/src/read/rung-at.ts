import { match } from 'ts-pattern';
import type { Holds, Where } from '../types.ts';

interface PlacedDecision {
  readonly holds: Holds;
  readonly where: Where;
}

// The rung that a decision shows on at a place, or null when it doesn't hold there. `place` is
// where the caller runs: a repo or branch of null stands for no repo or a detached HEAD.
export function rungAt(decision: PlacedDecision, place: Where): Holds | null {
  const inRepo = place.repo !== null && place.repo === decision.where.repo;
  const onBranch = inRepo && place.branch !== null && place.branch === decision.where.branch;
  const inSession = place.sessionID === decision.where.sessionID;

  return match(decision.holds)
    .with('everywhere', () => 'everywhere' as const)
    .with('repo', () => (inRepo ? ('repo' as const) : null))
    .with('branch', () => (onBranch ? ('branch' as const) : null))
    .with('session', () => (inSession ? ('session' as const) : null))
    .exhaustive();
}
