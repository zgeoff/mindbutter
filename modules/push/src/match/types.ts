import type { DecisionID } from '@mindbutter/decisions';

// A decision that may match: it is current and holds at the place.
export interface Candidate {
  readonly decisionID: DecisionID;
  readonly version: number;
  readonly recordedAt: string;
  readonly triggers: readonly string[];
}

// Turns each text into the words it holds, in order, as the matcher compares them.
export type Tokenize = (texts: readonly string[]) => Promise<string[][]>;

// The tokenizer of a PushStore adapter. It tokenizes the texts of a check, which differ every time,
// and the trigger phrases, which an adapter may remember. It handles one call at a time.
export interface Tokenizer {
  readonly tokenizeTexts: Tokenize;
  readonly tokenizePhrases: Tokenize;
}

export interface MatchedCandidate {
  readonly decisionID: DecisionID;
  readonly phrases: readonly string[];
}
