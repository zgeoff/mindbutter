import { formatCount } from './format-count.ts';
import { formatWholeNotice } from './format-whole-notice.ts';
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
      ? formatWholeNotice(handed.typed)
      : `Handed back ${handed.returned} of ${formatCount(handed.typed)}`;

  const problems = [];

  const hasFailed = (step: Failure['step']): boolean =>
    handed.failures.some((failure) => failure.step === step);

  if (hasFailed('lines-model') || hasFailed('lines-read')) {
    const which = handed.noted === 0 ? 'the notes' : 'some of the notes';

    problems.push(`without ${which} on short replies`);
  }

  // the notes are in this list, and the next compaction asks for them again
  if (hasFailed('lines-write')) {
    problems.push('with the notes on short replies not saved');
  }

  if (hasFailed('log-write')) {
    problems.push('with this compaction missing from the log');
  }

  return [count, ...problems].join(', ');
}
