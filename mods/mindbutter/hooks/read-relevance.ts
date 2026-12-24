import { buildDecisionState } from './build-decision-state.ts';
import { buildFailure } from './build-failure.ts';
import type { Serialize } from './create-queue.ts';
import { getAgentText } from './get-agent-text.ts';
import { readFlaggedIDs } from './read-flagged-ids.ts';
import { readKey } from './read-key.ts';
import { readSavedScores } from './read-saved-scores.ts';
import { readScores } from './read-scores.ts';
import type { CutContext, Failure, ModAPI, ModelCall, Scores } from './types.ts';

interface Relevance {
  readonly scores: Scores;

  // the messages the secret scan flagged, which are never sent
  readonly heldBackIDs: ReadonlySet<string>;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
}

// The score of each message: the saved ones, and new ones for the rest, which it saves. It never
// throws. An empty key command turns the scores off.
export async function readRelevance(
  $: Pick<ModAPI, 'fs' | 'http' | 'process'>,
  context: CutContext,
  serialize: Serialize,
): Promise<Relevance> {
  const nothing = { scores: {}, heldBackIDs: new Set<string>(), modelCalls: [], failures: [] };

  if (context.keyCommand.trim() === '') {
    return nothing;
  }

  // with nowhere to save an answer, every compaction would pay for the same one again
  if (context.sessionDir === null) {
    return { ...nothing, failures: [{ step: 'scores-read', reason: 'no-state-dir' }] };
  }

  const path = `${context.sessionDir}/scores.json`;
  const failures: Failure[] = [];
  let saved: Awaited<ReturnType<typeof readSavedScores>>;

  try {
    saved = await readSavedScores($, path);
  } catch (error) {
    return { ...nothing, failures: [buildFailure('scores-read', error)] };
  }

  if (!saved.isReadable) {
    failures.push({ step: 'scores-read', reason: 'unreadable-file' });
  }

  const known = { scores: saved.scores, heldBackIDs: new Set<string>(), modelCalls: [] };

  const unscored = context.messages
    .filter((message) => !Object.hasOwn(saved.scores, message.id))
    .map((message) => {
      const agentText = getAgentText(context.agentRows, message.agentRowsBefore);

      return {
        id: message.id,
        state: buildDecisionState(agentText, message.text, context.lines[message.id] ?? null),
        sources: [agentText, message.text],
      };
    });

  const scan = await readFlaggedIDs($, unscored);

  if (scan.failure !== null) {
    return { ...known, heldBackIDs: scan.flaggedIDs, failures: [...failures, scan.failure] };
  }

  const clean = unscored.filter((request) => !scan.flaggedIDs.has(request.id));

  if (clean.length === 0) {
    return { ...known, heldBackIDs: scan.flaggedIDs, failures };
  }

  const answer = await readKey($, context.keyCommand);

  if (answer.failure !== null) {
    return { ...known, heldBackIDs: scan.flaggedIDs, failures: [...failures, answer.failure] };
  }

  const asked = await readScores($, clean, answer.key);

  failures.push(...asked.failures);

  let scores: Scores = { ...saved.scores, ...asked.scores };

  if (Object.keys(asked.scores).length > 0) {
    try {
      // read again inside the queue: another compaction may have saved scores meanwhile
      await serialize(async () => {
        const latest = await readSavedScores($, path);

        // the first score saved for a message stands, and this list uses it too
        scores = { ...scores, ...latest.scores };

        await $.fs.write(path, JSON.stringify({ ...asked.scores, ...latest.scores }));
      });
    } catch (error) {
      failures.push(buildFailure('scores-write', error));
    }
  }

  return { scores, heldBackIDs: scan.flaggedIDs, modelCalls: [asked.modelCall], failures };
}
