import { buildChangesPrompt } from './build-changes-prompt.ts';
import { buildCompletionCall } from './build-completion-call.ts';
import { buildFailure } from './build-failure.ts';
import {
  CHANGES_MAX_TOKENS,
  CHANGES_MODEL,
  CHANGES_TIMEOUT_MS,
  MAX_UNREAD_MESSAGES,
} from './constants.ts';
import type { Serialize } from './create-queue.ts';
import { hasRecentChanges } from './has-recent-changes.ts';
import { parseChangesAnswer } from './parse-changes-answer.ts';
import { readSavedChanges } from './read-saved-changes.ts';
import type {
  ChangeOfMind,
  CompleteResult,
  CutContext,
  Failure,
  ModAPI,
  ModelCall,
  ShortReplyLines,
  TypedMessage,
} from './types.ts';

interface Changes {
  readonly changes: readonly ChangeOfMind[];

  // true when these are the saved ones, even if the model was asked too
  readonly isSaved: boolean;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
}

// The places where the user changed their mind: the saved ones while they are recent enough, or
// else a new answer, which it saves. It never throws.
export async function readChanges(
  $: Pick<ModAPI, 'fs' | 'model'>,
  context: CutContext,
  serialize: Serialize,
): Promise<Changes> {
  const nothing = { changes: [], isSaved: false, modelCalls: [] };

  // with nowhere to save an answer, every compaction would pay for the same one again
  if (context.sessionDir === null) {
    return { ...nothing, failures: [{ step: 'changes-read', reason: 'no-state-dir' }] };
  }

  const path = `${context.sessionDir}/changes.json`;
  const failures: Failure[] = [];
  let saved: Awaited<ReturnType<typeof readSavedChanges>>;

  try {
    saved = await readSavedChanges($, path);
  } catch (error) {
    return { ...nothing, failures: [buildFailure('changes-read', error)] };
  }

  if (!saved.isReadable) {
    failures.push({ step: 'changes-read', reason: 'unreadable-file' });
  }

  // a precompute has the time to ask, so it asks for any message the saved answer hasn't read
  const maxUnread = context.isPrecompute ? 0 : MAX_UNREAD_MESSAGES;

  if (hasRecentChanges(context.messages, saved.lastReadID, maxUnread)) {
    return { changes: saved.changes, isSaved: true, modelCalls: [], failures };
  }

  const asked = await readAnswer($, context.messages, context.lines);

  if (asked.changes === null) {
    return { ...nothing, modelCalls: [asked.modelCall], failures: [...failures, asked.failure] };
  }

  let changes = asked.changes;
  let isSaved = false;
  const lastReadID = context.messages.at(-1)?.id;

  try {
    // read again inside the queue: another compaction may have saved its answer meanwhile
    await serialize(async () => {
      const latest = await readSavedChanges($, path);

      // an ID that isn't here is of a message typed since this transcript was read
      const hasReadLess = context.messages
        .slice(0, -1)
        .some((message) => message.id === latest.lastReadID);

      if (latest.lastReadID === null || latest.lastReadID === saved.lastReadID || hasReadLess) {
        await $.fs.write(path, JSON.stringify({ lastReadID, changes }));
      } else {
        ({ changes } = latest);
        isSaved = true;
      }
    });
  } catch (error) {
    failures.push(buildFailure('changes-write', error));
  }

  return { changes, isSaved, modelCalls: [asked.modelCall], failures };
}

type Answer =
  | { readonly changes: readonly ChangeOfMind[]; readonly modelCall: ModelCall }
  | { readonly changes: null; readonly modelCall: ModelCall; readonly failure: Failure };

async function readAnswer(
  $: Pick<ModAPI, 'model'>,
  messages: readonly TypedMessage[],
  lines: ShortReplyLines,
): Promise<Answer> {
  const startedAtMs = Date.now();
  let result: CompleteResult | null = null;
  let reason: string | null = null;

  try {
    result = await $.model.complete({
      model: CHANGES_MODEL,
      prompt: buildChangesPrompt(messages, lines),
      maxTokens: CHANGES_MAX_TOKENS,
      timeoutMs: CHANGES_TIMEOUT_MS,
      thinking: true,
    });

    if (!result.isAnswered) {
      ({ reason } = buildFailure('changes-model', { code: result.reason }));
    }
  } catch (error) {
    ({ reason } = buildFailure('changes-model', error));
  }

  const modelCall = buildCompletionCall({
    job: 'changes-of-mind',
    model: CHANGES_MODEL,
    result,
    durationMs: Date.now() - startedAtMs,
    reason,
  });

  if (reason !== null) {
    return { changes: null, modelCall, failure: { step: 'changes-model', reason } };
  }

  const changes = parseChangesAnswer(
    result?.text ?? '',
    messages.map((message) => message.id),
  );

  return changes === null
    ? {
        changes,
        modelCall,
        failure: { step: 'changes-model', reason: 'unreadable-answer' },
      }
    : { changes, modelCall };
}
