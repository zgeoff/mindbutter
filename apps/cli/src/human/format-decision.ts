interface VersionOutput {
  readonly version: number;
  readonly title: string;
  readonly decision: string;
  readonly why: string;
  readonly rejected: readonly { readonly option: string; readonly why: string }[];
  readonly holds: string;
  readonly change: { readonly kind: string };
  readonly writer: { readonly writtenAt: string };
}

export interface DecisionOutput {
  readonly decisionID: string;
  readonly state: string;
  readonly versions: readonly VersionOutput[];
}

// The decision's latest version in words, then a line for each version in its history.
export function formatDecision(decision: DecisionOutput): string {
  const latest = decision.versions.at(-1);
  const head = `${decision.decisionID} (${decision.state})`;

  if (latest === undefined) {
    return head;
  }

  const rejected = latest.rejected.map((item) => `  Rejected: ${item.option}, because ${item.why}`);

  const history = decision.versions.map(
    (version) => `  v${version.version} ${version.change.kind} at ${version.writer.writtenAt}`,
  );

  return [
    `${head} ${latest.title}`,
    `Holds: ${latest.holds}`,
    `Decision: ${latest.decision}`,
    `Why: ${latest.why}`,
    ...rejected,
    'History:',
    ...history,
  ].join('\n');
}
