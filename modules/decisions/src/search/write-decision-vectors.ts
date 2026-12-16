import type { DecisionID, DecisionsDeps, SemanticSearch } from '../types.ts';
import { toStoredVector } from './to-stored-vector.ts';

// Encodes the latest version of each decision and stores its vectors, one decision at a time, until
// the clock reaches `deadlineAtMs`. A decision that the deadline cuts off stores nothing, and one
// that the encoder fails on is reported and skipped. Returns how many decisions it wrote.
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

      const encoded = await encodeBeforeDeadline(deps, semantic, toEncode, deadlineAtMs);

      if (encoded === null) {
        break;
      }

      await deps.store.writeVectors(
        entry.decisionID,
        entry.version,
        encoded.map((vector) => toStoredVector(vector)),
      );

      written += 1;
    } catch (error) {
      semantic.onError(error);
    }
  }

  return written;
}

const CHUNKS_PER_BATCH = 8;

// The vectors of the chunks, or null when the clock reaches the deadline before the last batch.
async function encodeBeforeDeadline(
  deps: DecisionsDeps,
  semantic: SemanticSearch,
  chunks: readonly string[],
  deadlineAtMs: number,
): Promise<Float32Array[] | null> {
  const vectors: Float32Array[] = [];

  for (let start = 0; start < chunks.length; start += CHUNKS_PER_BATCH) {
    if (deps.clock.now() >= deadlineAtMs) {
      return null;
    }

    vectors.push(
      ...(await semantic.encoder.encode(chunks.slice(start, start + CHUNKS_PER_BATCH), 'document')),
    );
  }

  return vectors;
}
