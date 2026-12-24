import { formatCount } from './format-count.ts';
import { formatNumber } from './format-number.ts';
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
      : `Handed back ${formatNumber(handed.returned)} of ${formatCount(handed.typed)}`;

  const problems = [];

  const hasFailed = (step: Failure['step']): boolean =>
    handed.failures.some((failure) => failure.step === step);

  if (hasFailed('lines-model') || hasFailed('lines-read')) {
    const which = handed.noted === 0 ? 'the notes' : 'some of the notes';

    problems.push(`without ${which} on short replies`);
  }

  // what wasn't saved still shaped this list, and the next compaction asks for it again
  if (hasFailed('lines-write')) {
    problems.push('with the notes on short replies not saved');
  }

  // an unreadable file is asked for afresh, so by itself it leaves nothing out
  const isMissing = (steps: readonly Failure['step'][]): boolean =>
    handed.failures.some(
      (failure) => steps.includes(failure.step) && failure.reason !== 'unreadable-file',
    );

  if (isMissing(['changes-model', 'changes-read'])) {
    problems.push('without checking for changes of mind');
  }

  if (hasFailed('changes-write')) {
    problems.push('with the changes of mind not saved');
  }

  if (isMissing(['scores-key', 'scores-model', 'scores-read', 'scores-scan'])) {
    problems.push('without the scores');
  }

  if (hasFailed('scores-write')) {
    problems.push('with the scores not saved');
  }

  if (hasFailed('log-write')) {
    problems.push('with this compaction missing from the log');
  }

  return [count, ...problems].join(', ');
}
