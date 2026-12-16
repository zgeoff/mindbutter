import type { DecisionSummary, Holds, IndexResult, Place, Where } from '../types.ts';

// The index's character limit, as decision 0007 sets it.
const INDEX_LIMIT = 10_000;

// Room kept for the count line.
const COUNT_LINE_RESERVE = 300;
const RUNGS: readonly Holds[] = ['session', 'branch', 'repo', 'everywhere'];

interface IndexedDecision {
  readonly summary: DecisionSummary;
  readonly rung: Holds;
}

// Builds a plain index: a header that carries the session ID to copy into each write, then one line
// per decision that holds here, narrowest rung first, in a flat list. Lines that don't
// fit in the limit are dropped, and the count line says how many.
export function buildIndex(
  place: Place,
  where: Where,
  decisions: readonly IndexedDecision[],
): IndexResult {
  const header = [
    `mindbutter: the owner's decisions that hold here. This session's ID is ${place.sessionID}.`,
    'Before you ask the owner something or decide for them, check this list and search mindbutter.',
    'Record each decision the owner makes with mindbutter_decisions_record.',
    `Repo: ${where.repo ?? 'none'}. Branch: ${where.branch ?? 'none'}.`,
  ];

  const lines = decisions
    .toSorted((left, right) => RUNGS.indexOf(left.rung) - RUNGS.indexOf(right.rung))
    .map((entry) => `- ${entry.summary.decisionID} [${entry.rung}] ${entry.summary.title}`);

  let used = header.join('\n').length;
  const shown: string[] = [];

  for (const line of lines) {
    const next = used + line.length + 1;

    if (next > INDEX_LIMIT - COUNT_LINE_RESERVE) {
      break;
    }

    shown.push(line);

    used = next;
  }

  const dropped = lines.length - shown.length;

  const count =
    dropped === 0
      ? `${shown.length} decisions shown.`
      : `${shown.length} decisions shown, ${dropped} left out: mindbutter decisions list --cwd ${place.cwd} --session-i-d ${place.sessionID}`;

  return { text: [...header, ...shown, count].join('\n'), shown: shown.length, dropped };
}
