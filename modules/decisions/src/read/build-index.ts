import type { DecisionSummary, Holds, IndexResult, Place, Where } from '../types.ts';

interface IndexedDecision {
  readonly summary: DecisionSummary;
  readonly rung: Holds;
}

// The rungs in the order the index lists them.
const RUNGS: readonly Holds[] = ['everywhere', 'repo', 'branch', 'session'];

// Builds the index text: a header, then a section for each rung that holds at the place, widest
// first and newest decision first. Past `limit` characters it drops the oldest line of the rung with
// the most lines, and a rung that lost lines ends with a count line naming the command that lists them.
export function buildIndex(
  place: Place,
  where: Where,
  decisions: readonly IndexedDecision[],
  limit: number,
): IndexResult {
  const header = [
    `mindbutter: the owner's decisions that hold here. This session's ID is ${place.sessionID}.`,
    'Before you ask the owner something or decide for them, check this list and search mindbutter.',
    'Record a decision only when it meets the bar in mindbutter_decisions_record.',
  ] as const;

  const sections = RUNGS.flatMap((rung) => {
    const heading = buildHeading(rung, where);

    return heading === null ? [] : [buildSection(rung, heading, decisions)];
  });

  const kept = sections.map((section) => section.lines.length);
  const headerLength = header.reduce((sum, line) => sum + line.length + 1, 0);

  while (headerLength + measureSections(place, sections, kept) - 1 > limit) {
    const index = pickLargestSection(kept);

    if (index === null) {
      break;
    }

    kept[index] = (kept[index] ?? 1) - 1;
  }

  // With every decision dropped, a folder path that is long enough still pushes the count lines
  // past the limit, so they name the folder and the session once, on the last line.
  const shared = headerLength + measureSections(place, sections, kept) - 1 > limit;

  const text = [
    ...header,
    ...sections.flatMap((section, index) =>
      renderSection(place, section, kept[index] ?? 0, shared),
    ),
    ...(shared ? [buildPlaceFlags(place)] : []),
  ].join('\n');

  const total = sections.reduce((sum, section) => sum + section.lines.length, 0);
  const shown = kept.reduce((sum, count) => sum + count, 0);

  if (text.length > limit) {
    const counts = sections
      .filter((section) => section.lines.length > 0)
      .map((section) => buildCountLine(place, section, 0, true));

    const body = [
      ...header.slice(1),
      ...counts,
      'Run from the folder where this session started. Add --session-i-d with your session ID.',
    ].join('\n');

    const heading =
      header[0].length + 1 + body.length <= limit
        ? header[0]
        : "mindbutter: the owner's decisions that hold here.";

    return { text: [heading, body].join('\n').slice(0, limit), shown: 0, dropped: total };
  }

  return { text, shown, dropped: total - shown };
}

// The heading of a rung, or null when the rung can't hold at this place: a folder outside a git
// repo has no repo or branch, and a detached HEAD has no branch.
function buildHeading(rung: Holds, where: Where): string | null {
  if (rung === 'everywhere') {
    return 'Everywhere';
  }

  if (rung === 'session') {
    return 'This session';
  }

  if (rung === 'repo') {
    return where.repo === null ? null : `This repo (${where.repo})`;
  }

  return where.repo === null || where.branch === null ? null : `This branch (${where.branch})`;
}

interface Section {
  readonly rung: Holds;
  readonly heading: string;

  // Newest first.
  readonly lines: readonly string[];

  // `prefix[count]` is the length of the first `count` lines, each with its line break.
  readonly prefix: readonly number[];
}

function buildSection(
  rung: Holds,
  heading: string,
  decisions: readonly IndexedDecision[],
): Section {
  const lines = decisions
    .filter((entry) => entry.rung === rung)
    .toSorted(
      (left, right) =>
        right.summary.recordedAt.localeCompare(left.summary.recordedAt) ||
        left.summary.decisionID.localeCompare(right.summary.decisionID),
    )
    .map((entry) => `- ${entry.summary.decisionID} ${entry.summary.title}`);

  const prefix = [0];

  for (const line of lines) {
    prefix.push((prefix.at(-1) ?? 0) + line.length + 1);
  }

  return { rung, heading, lines, prefix };
}

// The length of every section, each line with its line break.
function measureSections(
  place: Place,
  sections: readonly Section[],
  kept: readonly number[],
): number {
  return sections.reduce(
    (sum, section, index) =>
      sum + section.heading.length + 1 + measureBody(place, section, kept[index] ?? 0),
    0,
  );
}

const NONE_LINE = '(none)';

function measureBody(place: Place, section: Section, count: number): number {
  if (section.lines.length === 0) {
    return NONE_LINE.length + 1;
  }

  const countLine = count < section.lines.length ? buildCountLine(place, section, count) : null;

  return (section.prefix[count] ?? 0) + (countLine === null ? 0 : countLine.length + 1);
}

function buildCountLine(place: Place, section: Section, count: number, shared = false): string {
  const left = section.lines.length - count;
  const command = `- ${left} more: mindbutter decisions list --holds ${section.rung}`;

  return shared
    ? `${command} (add the flags on the last line)`
    : `${command} ${buildPlaceFlags(place)}`;
}

function buildPlaceFlags(place: Place): string {
  return `--cwd ${quoteForShell(place.cwd)} --session-i-d ${quoteForShell(place.sessionID)}`;
}

// Quotes a value for a POSIX shell, so that the command an agent copies keeps it as one argument.
function quoteForShell(value: string): string {
  return /^[\w@%+=:,./-]+$/u.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
}

// The section with the most lines, the widest on a tie, or null when every section is empty.
function pickLargestSection(kept: readonly number[]): number | null {
  let best: number | null = null;

  for (const [index, count] of kept.entries()) {
    if (count > 0 && (best === null || count > (kept[best] ?? 0))) {
      best = index;
    }
  }

  return best;
}

function renderSection(place: Place, section: Section, count: number, shared: boolean): string[] {
  if (section.lines.length === 0) {
    return [section.heading, NONE_LINE];
  }

  const lines = section.lines.slice(0, count);

  return count < section.lines.length
    ? [section.heading, ...lines, buildCountLine(place, section, count, shared)]
    : [section.heading, ...lines];
}
