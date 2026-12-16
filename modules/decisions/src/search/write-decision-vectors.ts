import type { DecisionID, DecisionsDeps, SemanticSearch } from '../types.ts';
import { toStoredVector } from './to-stored-vector.ts';

export interface VectorWrites {
  // The decisions whose vectors were stored by the deadline.
  readonly reached: DecisionID[];

  // The decisions whose last batch finished after the deadline. Their vectors are stored for later
  // searches, but the search that set the deadline didn't reach them.
  readonly late: DecisionID[];
}

// Encodes the latest version of each decision and stores its vectors, one decision at a time, until
// the clock reaches `deadlineAtMs`. A decision that the deadline cuts off between batches stores
// nothing, and one that the encoder fails on is reported and skipped.
export async function writeDecisionVectors(
  deps: DecisionsDeps,
  semantic: SemanticSearch,
  decisionIDs: readonly DecisionID[],
  deadlineAtMs: number,
): Promise<VectorWrites> {
  const writes: VectorWrites = { reached: [], late: [] };

  if (decisionIDs.length === 0) {
    return writes;
  }

  const texts = await deps.store.readTexts(decisionIDs);

  const order = new Map(decisionIDs.map((decisionID, index) => [decisionID, index]));

  const ordered = texts.toSorted(
    (left, right) => (order.get(left.decisionID) ?? 0) - (order.get(right.decisionID) ?? 0),
  );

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

      (deps.clock.now() > deadlineAtMs ? writes.late : writes.reached).push(entry.decisionID);
    } catch (error) {
      semantic.onError(error);
    }
  }

  return writes;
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
