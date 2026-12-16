import type { DecisionID, DecisionsDeps, SemanticSearch } from '../types.ts';
import { toStoredVector } from './to-stored-vector.ts';

// Encodes the latest version of each decision and stores its vectors, one decision at a time, until
// the clock reaches `deadlineAtMs`. An encoder that fails stops the run after it reports the error,
// and what it didn't reach stays unencoded. Returns how many decisions it wrote vectors for.
export async function writeDecisionVectors(
  deps: DecisionsDeps,
  semantic: SemanticSearch,
  decisionIDs: readonly DecisionID[],
  deadlineAtMs: number,
): Promise<number> {
  if (decisionIDs.length === 0) {
    return 0;
  }

  const texts = await deps.store.readTexts(decisionIDs);

  const order = new Map(decisionIDs.map((decisionID, index) => [decisionID, index]));

  const ordered = texts.toSorted(
    (left, right) => (order.get(left.decisionID) ?? 0) - (order.get(right.decisionID) ?? 0),
  );

  let written = 0;

  for (const entry of ordered) {
    if (deps.clock.now() >= deadlineAtMs) {
      break;
    }

    try {
      const chunks = semantic.encoder.splitText(entry.text);
      const toEncode = chunks.length === 0 ? [entry.text] : chunks;

      const encoded = await semantic.encoder.encode(toEncode, 'document');

      await deps.store.writeVectors(
        entry.decisionID,
        entry.version,
        encoded.map((vector) => toStoredVector(vector)),
      );

      written += 1;
    } catch (error) {
      semantic.onError(error);
      break;
    }
  }

  return written;
}
