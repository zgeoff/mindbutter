export interface SummaryOutput {
  readonly decisionID: string;
  readonly title: string;
  readonly holds: string;
  readonly state: string;
  readonly version: number;
}

// One line per decision: `dec_7Hq2 [repo] Release notes name each change (current, v2)`.
export function formatSummaries(summaries: readonly SummaryOutput[]): string {
  if (summaries.length === 0) {
    return 'No decisions.';
  }

  return summaries
    .map(
      (summary) =>
        `${summary.decisionID} [${summary.holds}] ${summary.title} (${summary.state}, v${summary.version})`,
    )
    .join('\n');
}
