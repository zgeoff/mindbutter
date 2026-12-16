import type { Decision } from '@mindbutter/decisions';

// Copies a decision's lists, because the contract's output types hold mutable lists.
export function buildDecisionOutput(decision: Decision) {
  return {
    ...decision,
    replacedBy: [...decision.replacedBy],
    versions: decision.versions.map((version) => ({
      ...version,
      rejected: [...version.rejected],
      replaces: [...version.replaces],
      triggers: [...version.triggers],
    })),
  };
}
