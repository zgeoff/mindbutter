import type { DecisionID, Holds, Where } from '@mindbutter/decisions';

// A decision that may match: it is current and lists at least one trigger phrase.
export interface Candidate {
  readonly decisionID: DecisionID;
  readonly version: number;
  readonly recordedAt: string;
  readonly holds: Holds;
  readonly where: Where;
  readonly triggers: readonly string[];

  // The number of words the matcher finds in each phrase the version lists.
  readonly wordCounts: ReadonlyMap<string, number>;
}

// Turns each text into the words it holds, in order, as the matcher compares them.
export type Tokenize = (texts: readonly string[]) => Promise<string[][]>;

// A trigger phrase as the matcher compares it, with the decisions that list it.
export interface PhraseEntry {
  readonly phrase: string;
  readonly words: readonly string[];
  readonly decisionIDs: readonly DecisionID[];
}

// The candidates, and their phrases filed under each phrase's first word, so a check looks up only
// the phrases that start with a word of its text.
export interface TriggerLookup {
  readonly candidates: ReadonlyMap<DecisionID, Candidate>;
  readonly byFirstWord: ReadonlyMap<string, readonly PhraseEntry[]>;
}
