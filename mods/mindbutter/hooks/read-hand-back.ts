import { buildFailure } from './build-failure.ts';
import { buildList } from './build-list.ts';
import { collectTypedMessages } from './collect-typed-messages.ts';
import { collectUnanswered } from './collect-unanswered.ts';
import type { Serialize } from './create-queue.ts';
import { isCandidateLine } from './is-candidate-line.ts';
import { readLines } from './read-lines.ts';
import { readSavedLines } from './read-saved-lines.ts';
import { readShortReplyLines } from './read-short-reply-lines.ts';
import type { Failure, ModAPI, ModelCall, ShortReplyLines } from './types.ts';

interface Place {
  readonly transcriptPath: string | null;

  // null when no state folder could be found
  readonly sessionDir: string | null;
}

interface HandBack {
  readonly typed: number;

  // null when there is nothing to hand back
  readonly list: ReturnType<typeof buildList> | null;
  readonly noted: number;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
}

// Reads what the user typed, asks for the missing lines on short replies, saves them, and builds
// the list. It never throws: a step that fails is a failure in the answer.
export async function readHandBack(
  $: Pick<ModAPI, 'fs' | 'model'>,
  place: Place,
  serialize: Serialize,
): Promise<HandBack> {
  const nothing = { typed: 0, list: null, noted: 0, modelCalls: [] };
  let transcript: ReturnType<typeof collectTypedMessages>;

  try {
    if (place.transcriptPath === null || place.transcriptPath === '') {
      return { ...nothing, failures: [{ step: 'transcript', reason: 'no-transcript' }] };
    }

    const rows = await readLines($, place.transcriptPath, isCandidateLine);

    transcript = collectTypedMessages(rows);
  } catch (error) {
    return { ...nothing, failures: [buildFailure('transcript', error)] };
  }

  const messages = transcript.messages;

  if (messages.length === 0) {
    return { ...nothing, failures: [] };
  }

  const answered = await readLinesForReplies($, place.sessionDir, transcript, serialize);

  const list = buildList(messages, answered.lines);
  const noted = list.returnedIDs.filter((id) => typeof answered.lines[id] === 'string').length;

  return {
    typed: messages.length,
    list,
    noted,
    modelCalls: answered.modelCalls,
    failures: answered.failures,
  };
}

interface Answered {
  readonly lines: ShortReplyLines;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
}

async function readLinesForReplies(
  $: Pick<ModAPI, 'fs' | 'model'>,
  sessionDir: string | null,
  transcript: ReturnType<typeof collectTypedMessages>,
  serialize: Serialize,
): Promise<Answered> {
  // with nowhere to save an answer, every compaction would pay for the same one again
  if (sessionDir === null) {
    return {
      lines: {},
      modelCalls: [],
      failures: [{ step: 'lines-read', reason: 'no-state-dir' }],
    };
  }

  const path = `${sessionDir}/lines.json`;
  const failures: Failure[] = [];
  let saved: Awaited<ReturnType<typeof readSavedLines>>;

  try {
    saved = await readSavedLines($, path);
  } catch (error) {
    return { lines: {}, modelCalls: [], failures: [buildFailure('lines-read', error)] };
  }

  if (!saved.isReadable) {
    failures.push({ step: 'lines-read', reason: 'unreadable-file' });
  }

  const batches = collectUnanswered(transcript.messages, saved.lines);

  const asked = await readShortReplyLines($, batches, transcript.agentRows);

  failures.push(...asked.failures);

  let lines: ShortReplyLines = { ...saved.lines, ...asked.lines };

  if (Object.keys(asked.lines).length > 0) {
    try {
      // read again inside the queue: another compaction may have saved lines meanwhile
      await serialize(async () => {
        const latest = await readSavedLines($, path);

        // the first answer saved for a reply stands, and this list uses it too
        lines = { ...lines, ...latest.lines };

        await $.fs.write(path, JSON.stringify({ ...asked.lines, ...latest.lines }));
      });
    } catch (error) {
      failures.push(buildFailure('lines-write', error));
    }
  }

  return { lines, modelCalls: asked.modelCalls, failures };
}
