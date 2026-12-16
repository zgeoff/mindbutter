export interface PushCheckOutput {
  readonly checkID: string;
  readonly at: string;
  readonly moment: string;
  readonly sessionID: string;
  readonly matches: readonly {
    readonly decisionID: string;
    readonly version: number;
    readonly phrase: string;
    readonly excerpt: string | null;
    readonly outcome: string;
  }[];
}

// One line for each check, then one for each match:
// `2026-12-01T09:30:00.000Z tool session s1: nothing matched`.
export function formatPushChecks(checks: readonly PushCheckOutput[]): string {
  if (checks.length === 0) {
    return 'No checks.';
  }

  return checks
    .flatMap((check) => {
      const head = `${check.at} ${check.moment} session ${check.sessionID}`;

      if (check.matches.length === 0) {
        return [`${head}: nothing matched`];
      }

      return [
        head,
        ...check.matches.map(
          (match) =>
            `  ${match.decisionID} v${match.version} "${match.phrase}" ${match.outcome}${
              match.excerpt === null ? '' : `: ${match.excerpt}`
            }`,
        ),
      ];
    })
    .join('\n');
}
