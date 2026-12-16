import { rungAt } from '@mindbutter/decisions';
import type { DecisionID, Where } from '@mindbutter/decisions';
import type { TriggerMatch } from '../types.ts';
import type { PhraseEntry, TriggerLookup } from './types.ts';

// The candidates that hold at `where`, each with the phrases whose words stand next to each other in
// order in one text. A word looks up only the phrases that start with it. A candidate in
// `alsoDecisionIDs` stays with no phrases when nothing matched.
export function collectMatches(
  lookup: TriggerLookup,
  textWords: readonly (readonly string[])[],
  where: Where,
  alsoDecisionIDs: readonly DecisionID[],
): TriggerMatch[] {
  const matched = new Set<PhraseEntry>();

  for (const words of textWords) {
    for (const [start, word] of words.entries()) {
      for (const entry of lookup.byFirstWord.get(word) ?? []) {
        if (!matched.has(entry) && hasPhraseAt(words, start, entry.words)) {
          matched.add(entry);
        }
      }
    }
  }

  const phrasesByDecision = new Map<DecisionID, Set<string>>(
    alsoDecisionIDs.map((decisionID) => [decisionID, new Set<string>()]),
  );

  for (const entry of matched) {
    for (const decisionID of entry.decisionIDs) {
      const phrases = phrasesByDecision.get(decisionID);

      if (phrases === undefined) {
        phrasesByDecision.set(decisionID, new Set([entry.phrase]));
      } else {
        phrases.add(entry.phrase);
      }
    }
  }

  return [...phrasesByDecision].flatMap(([decisionID, phrases]): TriggerMatch[] => {
    const candidate = lookup.candidates.get(decisionID);

    if (candidate === undefined || rungAt(candidate, where) === null) {
      return [];
    }

    return [
      {
        decisionID,
        version: candidate.version,
        recordedAt: candidate.recordedAt,
        wordCounts: candidate.wordCounts,
        phrases: [...new Set(candidate.triggers.filter((phrase) => phrases.has(phrase)))],
      },
    ];
  });
}

function hasPhraseAt(words: readonly string[], start: number, phrase: readonly string[]): boolean {
  return phrase.every((word, offset) => words[start + offset] === word);
}
