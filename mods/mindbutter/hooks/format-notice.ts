import type { Failure } from './types.ts';

interface Handed {
  readonly returned: number;
  readonly typed: number;
  readonly noted: number;
  readonly failures: readonly Failure[];
}

export function formatNotice(handed: Handed): string {
  const count =
    handed.returned === handed.typed
      ? `Handed back all ${handed.typed} messages`
      : `Handed back ${handed.returned} of ${handed.typed} messages`;

  const problems = [];

  if (handed.failures.some((failure) => failure.step.startsWith('lines-'))) {
    const which = handed.noted === 0 ? 'the notes' : 'some of the notes';

    problems.push(`without ${which} on short replies`);
  }

  if (handed.failures.some((failure) => failure.step === 'log-write')) {
    problems.push('with this compaction missing from the log');
  }

  return [count, ...problems].join(', ');
}
