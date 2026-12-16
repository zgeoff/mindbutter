import type { Outcome, PushHistory, PushedVersion, TriggerMatch } from '../types.ts';

// A check pushes at most this many decisions.
const PUSH_CAP = 3;

type PlannedOutcome = Exclude<Outcome, 'pushed'>;

export interface PlannedMatch {
  readonly match: TriggerMatch;

  // The phrase to log: the matched phrase with the most words.
  readonly phrase: string;
  readonly outcome: PlannedOutcome;
}

interface NamedMatch {
  readonly match: TriggerMatch;
  readonly phrase: string;
}

// Decides what each matched decision becomes: `already-pushed` when the session got its current
// version; else `prepared` for the three with the most words in their phrase, newest first on a tie,
// and `over-cap` for the rest. With no matched phrase, it keeps its prepared one's if listed.
export function collectPushPlan(
  matches: readonly TriggerMatch[],
  history: PushHistory,
): PlannedMatch[] {
  const delivered = new Set(history.delivered.map((entry) => buildKey(entry)));

  const preparedPhrases = new Map(
    history.prepared.map((entry) => [entry.decisionID, entry.phrase]),
  );

  const named = matches.flatMap((match): NamedMatch[] => {
    const phrase = pickPhrase(match) ?? pickPrepared(match, preparedPhrases);

    return phrase === undefined ? [] : [{ match, phrase }];
  });

  const ranked = named
    .filter((entry) => !delivered.has(buildKey(entry.match)))
    .toSorted(
      (left, right) =>
        countWords(right) - countWords(left) ||
        right.match.recordedAt.localeCompare(left.match.recordedAt) ||
        left.match.decisionID.localeCompare(right.match.decisionID),
    );

  return [
    ...ranked.slice(0, PUSH_CAP).map((entry) => buildPlanned(entry, 'prepared')),
    ...ranked.slice(PUSH_CAP).map((entry) => buildPlanned(entry, 'over-cap')),
    ...named
      .filter((entry) => delivered.has(buildKey(entry.match)))
      .map((entry) => buildPlanned(entry, 'already-pushed')),
  ];
}

function buildKey(entry: PushedVersion): string {
  return `${entry.decisionID}@${entry.version}`;
}

// The phrase with the most words, the first one the decision lists on a tie.
function pickPhrase(match: TriggerMatch): string | undefined {
  let best: string | undefined;

  for (const phrase of match.phrases) {
    if (best === undefined || countPhraseWords(match, phrase) > countPhraseWords(match, best)) {
      best = phrase;
    }
  }

  return best;
}

// The words of a phrase as the matcher counted them, so ranking and matching agree.
function countPhraseWords(match: TriggerMatch, phrase: string): number {
  return match.wordCounts.get(phrase) ?? 0;
}

function pickPrepared(
  match: TriggerMatch,
  preparedPhrases: ReadonlyMap<string, string>,
): string | undefined {
  const phrase = preparedPhrases.get(match.decisionID);

  return phrase !== undefined && match.wordCounts.has(phrase) ? phrase : undefined;
}

function countWords(entry: NamedMatch): number {
  return countPhraseWords(entry.match, entry.phrase);
}

function buildPlanned(entry: NamedMatch, outcome: PlannedOutcome): PlannedMatch {
  return { match: entry.match, phrase: entry.phrase, outcome };
}
