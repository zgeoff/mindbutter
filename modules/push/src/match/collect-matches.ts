import type { Candidate, MatchedCandidate } from './types.ts';

// The candidates with the phrases that match a text, each text on its own: a phrase matches when its
// words stand in the text in order and next to each other. A candidate that matched nothing stays,
// with no phrases, when `alsoDecisionIDs` holds its ID.
export function collectMatches(
  candidates: readonly Candidate[],
  textWords: readonly (readonly string[])[],
  phraseWords: ReadonlyMap<string, readonly string[]>,
  alsoDecisionIDs: ReadonlySet<string>,
): MatchedCandidate[] {
  const indexes = textWords.map((words) => indexPositions(words));

  return candidates.flatMap((candidate) => {
    const phrases = candidate.triggers.filter((phrase) =>
      indexes.some((index) => hasPhrase(index, phraseWords.get(phrase) ?? [])),
    );

    if (phrases.length === 0 && !alsoDecisionIDs.has(candidate.decisionID)) {
      return [];
    }

    return [{ decisionID: candidate.decisionID, phrases: [...new Set(phrases)] }];
  });
}

interface TextIndex {
  readonly words: readonly string[];

  // Where each word stands in the text.
  readonly positions: ReadonlyMap<string, readonly number[]>;
}

function indexPositions(words: readonly string[]): TextIndex {
  const positions = new Map<string, number[]>();

  for (const [position, word] of words.entries()) {
    const held = positions.get(word);

    if (held === undefined) {
      positions.set(word, [position]);
    } else {
      held.push(position);
    }
  }

  return { words, positions };
}

function hasPhrase(index: TextIndex, phrase: readonly string[]): boolean {
  const [first, ...rest] = phrase;

  if (first === undefined) {
    return false;
  }

  return (index.positions.get(first) ?? []).some((start) =>
    rest.every((word, offset) => index.words[start + 1 + offset] === word),
  );
}
