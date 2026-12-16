import { collectStates } from '@mindbutter/decisions';
import type { DecisionID, LatestVersion } from '@mindbutter/decisions';
import type { Candidate, PhraseEntry, TriggerLookup } from './types.ts';

// Files each current decision that lists a trigger phrase, and each of its phrases under the phrase's
// first word. `phraseWords` holds the words of every phrase, as the matcher compares them. A phrase
// with no words is never filed, so it never matches.
export function buildTriggerLookup(
  latest: readonly LatestVersion[],
  phraseWords: ReadonlyMap<string, readonly string[]>,
): TriggerLookup {
  const states = collectStates(latest);

  const candidates = new Map<DecisionID, Candidate>();
  const decisionsByPhrase = new Map<string, DecisionID[]>();

  for (const version of latest) {
    if (states.get(version.decisionID)?.state !== 'current' || version.triggers.length === 0) {
      continue;
    }

    candidates.set(version.decisionID, {
      decisionID: version.decisionID,
      version: version.version,
      recordedAt: version.recordedAt,
      holds: version.holds,
      where: version.where,
      triggers: version.triggers,
      wordCounts: new Map(
        version.triggers.map((phrase) => [phrase, phraseWords.get(phrase)?.length ?? 0]),
      ),
    });

    for (const phrase of new Set(version.triggers)) {
      const listed = decisionsByPhrase.get(phrase);

      if (listed === undefined) {
        decisionsByPhrase.set(phrase, [version.decisionID]);
      } else {
        listed.push(version.decisionID);
      }
    }
  }

  const byFirstWord = new Map<string, PhraseEntry[]>();

  for (const [phrase, decisionIDs] of decisionsByPhrase) {
    const words = phraseWords.get(phrase) ?? [];
    const [first] = words;

    if (first === undefined) {
      continue;
    }

    const filed = byFirstWord.get(first);
    const entry = { phrase, words, decisionIDs };

    if (filed === undefined) {
      byFirstWord.set(first, [entry]);
    } else {
      filed.push(entry);
    }
  }

  return { candidates, byFirstWord };
}
