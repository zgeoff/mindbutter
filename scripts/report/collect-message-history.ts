import type { Run } from './types.ts';

interface MessageCompaction {
  readonly sessionID: string;
  readonly runID: string;
  readonly at: string;
  readonly trigger: Run['trigger'];

  // null when the run installed nothing, or wrote no result to say
  readonly had: boolean | null;

  // why the agent didn't have it
  readonly reason: string | null;
}

// Each compaction of a session since a message, and any that names it. `typedAtMs` is when the
// transcript says the message was typed; without it, the history starts at the first compaction that names the message.
export function collectMessageHistory(
  messageID: string,
  runs: readonly Run[],
  typedAtMs: number | null,
): MessageCompaction[] {
  const isNamedBy = (run: Run): boolean =>
    run.result?.returnedIDs.includes(messageID) === true ||
    run.result?.leftOut.some((left) => left.id === messageID) === true;

  const firstNamed = runs.findIndex((run) => isNamedBy(run));
  let since: readonly Run[] = [];

  if (typedAtMs !== null) {
    // a message can get its time in the transcript after a compaction that read it had started
    since = runs.filter((run) => Date.parse(run.startedAt) >= typedAtMs || isNamedBy(run));
  } else if (firstNamed !== -1) {
    since = runs.slice(firstNamed);
  }

  return since.map((run) => {
    const verdict = judgeRun(messageID, run);

    return {
      sessionID: run.sessionID,
      runID: run.runID,
      at: run.result?.at ?? run.startedAt,
      trigger: run.trigger,
      had: verdict.had,
      reason: verdict.reason,
    };
  });
}

function judgeRun(messageID: string, run: Run): Pick<MessageCompaction, 'had' | 'reason'> {
  const result = run.result;

  if (result === null) {
    return { had: null, reason: 'unfinished' };
  }

  if (result.outcome === 'skipped') {
    return { had: null, reason: 'skipped' };
  }

  if (run.trigger === 'precompute') {
    return { had: null, reason: 'precompute' };
  }

  if (result.returnedIDs.includes(messageID)) {
    return { had: true, reason: null };
  }

  const left = result.leftOut.find((entry) => entry.id === messageID);

  return { had: false, reason: left?.step ?? result.failures[0]?.step ?? 'not-collected' };
}
