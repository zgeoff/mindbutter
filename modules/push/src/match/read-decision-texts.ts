import type { DecisionStore } from '@mindbutter/decisions';
import type { DecisionText, PushedVersion } from '../types.ts';

// The title, text and reason of each version asked for that is still its decision's newest and not
// a retraction, from one snapshot. A version that changed since it matched is left out.
export function readDecisionTexts(
  decisions: Pick<DecisionStore, 'readSnapshot'>,
  versions: readonly PushedVersion[],
): Promise<DecisionText[]> {
  return decisions.readSnapshot(async (snapshot) => {
    const texts: DecisionText[] = [];

    for (const wanted of versions) {
      const stored = await snapshot.readDecision(wanted.decisionID);

      const newest = stored.at(-1);

      if (newest?.version === wanted.version && newest.change.kind !== 'retracted') {
        texts.push({
          decisionID: newest.decisionID,
          version: newest.version,
          title: newest.title,
          decision: newest.decision,
          why: newest.why,
        });
      }
    }

    return texts;
  });
}
