import type { AttachResult, AttachSourceInput, DecisionsDeps } from '../types.ts';

// Adds the transcript place to a version that has none. A version that has one keeps it.
export async function attachSource(
  deps: DecisionsDeps,
  input: AttachSourceInput,
): Promise<AttachResult> {
  const versions = await deps.store.readDecision(input.decisionID);

  if (!versions.some((version) => version.version === input.version)) {
    return { kind: 'not-found', decisionID: input.decisionID };
  }

  await deps.store.attachSource(input.decisionID, input.version, input.transcript);

  return { kind: 'attached' };
}
