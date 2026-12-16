import type { DecisionSummary, Holds, LatestVersion, State, Where } from '../types.ts';
import { collectStates } from './collect-states.ts';
import { rungAt } from './rung-at.ts';

interface SummaryFilter {
  // Where the caller runs, as the workspace read it, or null for an unscoped read.
  readonly place: Where | null;
  readonly holds?: Holds | undefined;
  readonly states?: readonly State[] | undefined;
  readonly since?: string | undefined;
}

export interface PlacedSummary {
  readonly summary: DecisionSummary;

  // The rung the decision shows on at the place, or null when it doesn't hold there.
  readonly rung: Holds | null;
}

// Picks the decisions that pass the filter, oldest first. With a place, a decision must hold there,
// and `holds` means the rung it shows on; without, `holds` means its stored rung.
export function collectSummaries(
  latest: readonly LatestVersion[],
  filter: SummaryFilter,
): PlacedSummary[] {
  const states = collectStates(latest);
  const wanted = filter.states ?? (['current'] as const);

  return latest
    .map((version): PlacedSummary => {
      const state = states.get(version.decisionID)?.state ?? 'current';

      return {
        summary: {
          decisionID: version.decisionID,
          title: version.title,
          holds: version.holds,
          where: version.where,
          state,
          version: version.version,
          recordedAt: version.recordedAt,
        },
        rung: filter.place === null ? version.holds : rungAt(version, filter.place),
      };
    })
    .filter((entry) => {
      const sinceOk =
        filter.since === undefined ||
        Date.parse(entry.summary.recordedAt) >= Date.parse(filter.since);

      const rungOk = filter.holds === undefined || entry.rung === filter.holds;

      return wanted.includes(entry.summary.state) && sinceOk && rungOk && entry.rung !== null;
    })
    .toSorted((left, right) => compareSummaries(left.summary, right.summary));
}

function compareSummaries(left: DecisionSummary, right: DecisionSummary): number {
  return (
    left.recordedAt.localeCompare(right.recordedAt) ||
    left.decisionID.localeCompare(right.decisionID)
  );
}
