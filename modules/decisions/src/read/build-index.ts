import type { DecisionSummary, Holds, IndexResult, Place, Where } from '../types.ts';

// The index's character limit, as decision 0007 sets it.
const INDEX_LIMIT = 10_000;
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

  // Room for the longest count line, which says every decision was left out.
  const reserve = buildCountLine(place, 0, lines.length).length + 1;
  let used = header.join('\n').length;
  const shown: string[] = [];

  for (const line of lines) {
    const next = used + line.length + 1;

    if (next > INDEX_LIMIT - reserve) {
      break;
    }

    shown.push(line);

    used = next;
  }

  const dropped = lines.length - shown.length;
  const count = buildCountLine(place, shown.length, dropped);

  return { text: [...header, ...shown, count].join('\n'), shown: shown.length, dropped };
}

function buildCountLine(place: Place, shown: number, dropped: number): string {
  return dropped === 0
    ? `${shown} decisions shown.`
    : `${shown} decisions shown, ${dropped} left out: mindbutter decisions list --cwd ${quoteForShell(place.cwd)} --session-i-d ${quoteForShell(place.sessionID)}`;
}

// Quotes a value for a POSIX shell, so that the command an agent copies keeps it as one argument.
function quoteForShell(value: string): string {
  return /^[\w@%+=:,./-]+$/u.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
}
