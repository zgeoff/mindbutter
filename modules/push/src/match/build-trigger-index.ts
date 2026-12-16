import type { DecisionID, LatestVersion, Where } from '@mindbutter/decisions';
import type { TriggerMatch } from '../types.ts';
import { buildTriggerLookup } from './build-trigger-lookup.ts';
import { collectMatches } from './collect-matches.ts';
import type { Tokenize, TriggerLookup } from './types.ts';

export interface TriggerIndex {
  // Takes in the newest version of each decision given, and tokenizes each phrase it hasn't seen.
  // A check that runs meanwhile matches against the index as it was.
  readonly update: (latest: readonly LatestVersion[]) => Promise<void>;

  // The current decisions that hold at `where`, each with the phrases that match a text, and each
  // decision in `alsoDecisionIDs` that holds there, matched or not. It tokenizes the texts once.
  readonly match: (
    texts: readonly string[],
    where: Where,
    alsoDecisionIDs: readonly DecisionID[],
  ) => Promise<TriggerMatch[]>;

  // Whether the decision is current at that version, as of the last update.
  readonly isCurrent: (decisionID: DecisionID, version: number) => boolean;
}

// The trigger phrases of the current decisions, kept in memory and tokenized once each, so a check
// only tokenizes its own text. The store that owns the decisions calls `update` after each write.
export function buildTriggerIndex(tokenize: Tokenize): TriggerIndex {
  const latestByID = new Map<DecisionID, LatestVersion>();
  const phraseWords = new Map<string, readonly string[]>();

  let lookup: TriggerLookup = buildTriggerLookup([], phraseWords);

  return {
    update: async (latest) => {
      const unseen = [...new Set(latest.flatMap((version) => version.triggers))].filter(
        (phrase) => !phraseWords.has(phrase),
      );

      const words = await tokenize(unseen);

      for (const [index, phrase] of unseen.entries()) {
        phraseWords.set(phrase, words[index] ?? []);
      }

      for (const version of latest) {
        latestByID.set(version.decisionID, version);
      }

      lookup = buildTriggerLookup([...latestByID.values()], phraseWords);
    },
    match: async (texts, where, alsoDecisionIDs) => {
      const held = lookup;
      const textWords = texts.length === 0 ? [] : await tokenize(texts);

      return collectMatches(held, textWords, where, alsoDecisionIDs);
    },
    isCurrent: (decisionID, version) => lookup.candidates.get(decisionID)?.version === version,
  };
}
