import type { DecisionID, DecisionStore, Where } from '@mindbutter/decisions';
import type { TriggerMatch } from '../types.ts';
import { collectCandidates } from './collect-candidates.ts';
import { collectMatches } from './collect-matches.ts';
import type { Tokenizer } from './types.ts';

export interface TriggerQuery {
  readonly texts: readonly string[];
  readonly where: Where;
  readonly alsoDecisionIDs: readonly DecisionID[];
}

// Reads the decisions that hold at `where` from the decision store and matches each one's phrases
// against the texts, as every PushStore adapter does. The adapter supplies the tokenizer. It runs
// between the two snapshots, so it may use the database connection, one call at a time.
export async function readTriggerMatches(
  decisions: Pick<DecisionStore, 'readSnapshot'>,
  tokenizer: Tokenizer,
  query: TriggerQuery,
): Promise<TriggerMatch[]> {
  const latest = await decisions.readSnapshot((snapshot) => snapshot.readLatest());

  const candidates = collectCandidates(latest, query.where, query.alsoDecisionIDs);
  const phrases = [...new Set(candidates.flatMap((candidate) => candidate.triggers))];

  const textWords = await tokenizer.tokenizeTexts(query.texts);
  const phraseTokens = await tokenizer.tokenizePhrases(phrases);

  const matched = collectMatches(
    candidates,
    textWords,
    new Map(phrases.map((phrase, index) => [phrase, phraseTokens[index] ?? []])),
    new Set(query.alsoDecisionIDs),
  );

  const byID = new Map(candidates.map((candidate) => [candidate.decisionID, candidate]));

  return decisions.readSnapshot(async (snapshot) => {
    const matches: TriggerMatch[] = [];

    for (const entry of matched) {
      const versions = await snapshot.readDecision(entry.decisionID);

      const written = versions.at(-1);
      const candidate = byID.get(entry.decisionID);

      if (written !== undefined && candidate !== undefined) {
        matches.push({
          decisionID: entry.decisionID,
          version: written.version,
          title: written.title,
          decision: written.decision,
          why: written.why,
          recordedAt: candidate.recordedAt,
          phrases: entry.phrases,
        });
      }
    }

    return matches;
  });
}
