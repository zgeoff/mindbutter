import { buildCutList } from './build-cut-list.ts';
import { buildEntries } from './build-entries.ts';
import { buildFailure } from './build-failure.ts';
import { collectTypedMessages } from './collect-typed-messages.ts';
import { collectUnanswered } from './collect-unanswered.ts';
import type { Serialize } from './create-queue.ts';
import { findWholeList } from './find-whole-list.ts';
import { isCandidateLine } from './is-candidate-line.ts';
import { readChanges } from './read-changes.ts';
import { readLines } from './read-lines.ts';
import { readRelevance } from './read-relevance.ts';
import { readSavedLines } from './read-saved-lines.ts';
import { readShortReplyLines } from './read-short-reply-lines.ts';
import type {
  CutContext,
  CutDetails,
  Entry,
  Failure,
  FillStep,
  LeftOutMessage,
  ModAPI,
  ModelCall,
  ShortReplyLines,
  TypedMessage,
} from './types.ts';

interface Place {
  readonly transcriptPath: string | null;

  // null when no state folder could be found
  readonly sessionDir: string | null;
}

interface Settings {
  readonly isPrecompute: boolean;

  // prints the key of the decision model; empty turns the scores off
  readonly keyCommand: string;
}

interface HandBackList {
  // null for a precompute, whose list no one would read
  readonly text: string | null;
  readonly returnedIDs: readonly string[];
  readonly leftOut: readonly LeftOutMessage[];

  // null for a whole list
  readonly cut: CutDetails | null;
}

interface HandBack {
  readonly typed: number;

  // null when there is nothing to hand back
  readonly list: HandBackList | null;
  readonly noted: number;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
}

// Reads what the user typed, asks for the missing lines on short replies, saves them, and builds
// the list. Only a list over the limit is cut, and only then are the other models asked. It never
// throws: a step that fails is a failure in the answer.
export async function readHandBack(
  $: Pick<ModAPI, 'fs' | 'http' | 'model' | 'process'>,
  place: Place,
  settings: Settings,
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

  const entries = buildEntries(messages, answered.lines);
  const whole = findWholeList(entries);

  const built =
    whole === null
      ? await readCutList(
          $,
          {
            sessionDir: place.sessionDir,
            messages,
            agentRows: transcript.agentRows,
            lines: answered.lines,
            isPrecompute: settings.isPrecompute,
            keyCommand: settings.keyCommand,
          },
          entries,
          serialize,
        )
      : {
          list: settings.isPrecompute
            ? buildUnbuiltList(messages, null)
            : {
                text: whole,
                returnedIDs: messages.map((message) => message.id),
                leftOut: [],
                cut: null,
              },
          modelCalls: [],
          failures: [],
        };

  const noted = built.list.returnedIDs.filter(
    (id) => typeof answered.lines[id] === 'string',
  ).length;

  return {
    typed: messages.length,
    list: built.list,
    noted,
    modelCalls: [...answered.modelCalls, ...built.modelCalls],
    failures: [...answered.failures, ...built.failures],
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

interface BuiltCut {
  readonly list: HandBackList;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
}

async function readCutList(
  $: Pick<ModAPI, 'fs' | 'http' | 'model' | 'process'>,
  context: CutContext,
  entries: readonly Entry[],
  serialize: Serialize,
): Promise<BuiltCut> {
  const [changes, relevance] = await Promise.all([
    readChanges($, context, serialize),
    readRelevance($, context, serialize),
  ]);

  const asked = {
    modelCalls: [...changes.modelCalls, ...relevance.modelCalls],
    failures: [...changes.failures, ...relevance.failures],
  };

  if (context.isPrecompute) {
    const list = buildUnbuiltList(context.messages, {
      changesOfMind: 0,
      newest: 0,
      scored: 0,
      heldBackBySecretScan: relevance.heldBackIDs.size,
      isSavedChangesUsed: changes.isSaved,
      returnedBy: [],
    });

    return { list, ...asked };
  }

  const changedIDs = changes.changes.flatMap((change) => [
    ...change.earlierIDs,
    ...change.laterIDs,
  ]);

  const list = buildCutList(entries, {
    changedIDs: new Set(changedIDs),
    scores: relevance.scores,
    heldBackIDs: relevance.heldBackIDs,
  });

  const countStep = (step: FillStep): number =>
    list.returnedBy.filter((returned) => returned.step === step).length;

  return {
    list: {
      text: list.text,
      returnedIDs: list.returnedBy.map((returned) => returned.id),
      leftOut: list.leftOut,
      cut: {
        changesOfMind: countStep('change-of-mind'),
        newest: countStep('newest'),
        scored: countStep('scored'),
        heldBackBySecretScan: relevance.heldBackIDs.size,
        isSavedChangesUsed: changes.isSaved,
        returnedBy: list.returnedBy,
      },
    },
    ...asked,
  };
}

// What a precompute has in place of a list: every message is left out until the compaction that
// uses its summary.
function buildUnbuiltList(messages: readonly TypedMessage[], cut: CutDetails | null): HandBackList {
  return {
    text: null,
    returnedIDs: [],
    leftOut: messages.map((message) => ({ id: message.id, step: 'precompute' })),
    cut,
  };
}
