import { match } from 'ts-pattern';
import type { Holds, Where } from '../types.ts';

interface Placed {
  readonly holds: Holds;
  readonly where: Where;
}

// Whether a decision may replace another: `everywhere` covers every decision, `repo` covers the
// same repo's repo, branch and session decisions, `branch` covers the same branch's branch and
// session decisions, and `session` covers the same session's.
export function canCover(replacer: Placed, target: Placed): boolean {
  const sameRepo = replacer.where.repo !== null && replacer.where.repo === target.where.repo;

  const sameBranch =
    sameRepo && replacer.where.branch !== null && replacer.where.branch === target.where.branch;

  return match(replacer.holds)
    .with('everywhere', () => true)
    .with('repo', () => sameRepo && target.holds !== 'everywhere')
    .with('branch', () => sameBranch && (target.holds === 'branch' || target.holds === 'session'))
    .with(
      'session',
      () => target.holds === 'session' && replacer.where.sessionID === target.where.sessionID,
    )
    .exhaustive();
}
