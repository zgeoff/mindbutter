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

// A decision that changed between the two snapshots is matched again, this many times at most.
const MAX_ATTEMPTS = 3;

// Reads the decisions that hold at `where` from the decision store and matches each one's phrases
// against the texts. The tokenizer runs between two snapshots, so it may use the database
// connection, one call at a time. A decision that changed between the snapshots is matched again.
export async function readTriggerMatches(
  decisions: Pick<DecisionStore, 'readSnapshot'>,
  tokenizer: Tokenizer,
  query: TriggerQuery,
): Promise<TriggerMatch[]> {
  let matches: TriggerMatch[] = [];

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const read = await readOnce(decisions, tokenizer, query);

    matches = read.matches;

    if (!read.changed) {
      break;
    }
  }

  return matches;
}

interface Read {
  readonly matches: TriggerMatch[];

  // Whether a matched decision changed between the snapshots.
  readonly changed: boolean;
}

async function readOnce(
  decisions: Pick<DecisionStore, 'readSnapshot'>,
  tokenizer: Tokenizer,
  query: TriggerQuery,
): Promise<Read> {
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
    const latestNow = await snapshot.readLatest();

    const current = new Map(
      collectCandidates(latestNow, query.where, query.alsoDecisionIDs).map((candidate) => [
        candidate.decisionID,
        candidate,
      ]),
    );

    const matches: TriggerMatch[] = [];
    let changed = false;

    for (const entry of matched) {
      const candidate = byID.get(entry.decisionID);

      if (candidate === undefined || current.get(entry.decisionID)?.version !== candidate.version) {
        changed = true;
        continue;
      }

      const versions = await snapshot.readDecision(entry.decisionID);

      const written = versions.find((version) => version.version === candidate.version);

      if (written !== undefined) {
        matches.push({
          decisionID: entry.decisionID,
          version: written.version,
          title: written.title,
          decision: written.decision,
          why: written.why,
          recordedAt: candidate.recordedAt,
          triggers: candidate.triggers,
          phrases: entry.phrases,
        });
      }
    }

    return { matches, changed };
  });
}
