import { buildFailure } from './build-failure.ts';
import type { Serialize } from './create-queue.ts';
import { formatNotice } from './format-notice.ts';
import { isEarlierList } from './is-earlier-list.ts';
import { readHandBack } from './read-hand-back.ts';
import { resolveStateDir } from './resolve-state-dir.ts';
import type {
  CompactInput,
  CompactResult,
  CutDetails,
  Failure,
  LeftOutMessage,
  LogRecord,
  ModAPI,
  ResultRecord,
  SessionMessage,
} from './types.ts';
import { writeLogRecord } from './write-log-record.ts';

interface Memory {
  // the notice for each list handed back, by the list's text
  readonly notices: Map<string, string>;
  readonly serialize: Serialize;

  // the user's setting: a command that prints a key, never to be logged
  readonly keyCommand: string;
}

export async function runCompaction(
  $: ModAPI,
  event: CompactInput,
  next: (event: CompactInput) => Promise<CompactResult>,
  memory: Memory,
): Promise<CompactResult> {
  // a subagent's compaction is not the user's
  if (event.agentId !== undefined) {
    return next(event);
  }

  const startedAtMs = Date.now();
  const runID = crypto.randomUUID();

  const place = await readPlace($);

  const logFailures: Failure[] = [];

  const writeRecord = async (record: LogRecord): Promise<void> => {
    try {
      if (place.sessionDir === null) {
        logFailures.push({ step: 'log-write', reason: 'no-state-dir' });
      } else {
        await writeLogRecord($, place.sessionDir, record);
      }
    } catch (error) {
      const failure = buildFailure('log-write', error);

      logFailures.push(failure);
      $.ui.log(`mindbutter: log not written; ${failure.reason}`, { to: 'debug' });
    }
  };

  await writeRecord({
    schemaVersion: 2,
    type: 'start',
    runID,
    at: new Date(startedAtMs).toISOString(),
    trigger: event.trigger,
    transcriptPath: place.transcriptPath,
  });

  const result = await next({ ...event, messages: dropLists(event.messages) });

  const record: Omit<ResultRecord, 'at' | 'durationMs' | 'failures'> = {
    schemaVersion: 2,
    type: 'result',
    runID,
    trigger: event.trigger,
    outcome: 'compacted',
    list: 'whole',
    cut: null,
    typed: 0,
    returned: 0,
    returnedIDs: [],
    leftOut: [],
    listCharacters: 0,
    modelCalls: [],
  };

  const finishRecord = (failures: readonly Failure[]): ResultRecord => {
    const nowMs = Date.now();

    return {
      ...record,
      at: new Date(nowMs).toISOString(),
      failures: [...logFailures, ...failures],
      durationMs: nowMs - startedAtMs,
    };
  };

  if (result.messages === undefined) {
    await writeRecord({ ...finishRecord([]), outcome: 'skipped' });

    return result;
  }

  const messages = dropLists(result.messages);

  try {
    const isPrecompute = event.trigger === 'precompute';

    const handBack = await readHandBack(
      $,
      place,
      { isPrecompute, keyCommand: memory.keyCommand },
      memory.serialize,
    );

    const list = handBack.list;
    const isInstalled = list !== null && !isPrecompute;
    const returnedIDs = isInstalled ? list.returnedIDs : [];

    const finished: ResultRecord = {
      ...finishRecord(handBack.failures),
      list: list === null || list.cut === null ? 'whole' : 'cut',
      cut: buildCutDetails(list?.cut ?? null, isInstalled),
      typed: handBack.typed,
      returned: returnedIDs.length,
      returnedIDs,
      leftOut: collectLeftOut(list, isPrecompute),
      listCharacters: isInstalled ? list.text.length : 0,
      modelCalls: handBack.modelCalls,
    };

    await writeRecord(finished);

    for (const failure of finished.failures) {
      $.ui.log(`mindbutter: ${failure.step} failed; ${failure.reason}`, { to: 'debug' });
    }

    if (!isInstalled) {
      return { ...result, messages };
    }

    memory.notices.set(
      list.text,
      formatNotice({
        returned: returnedIDs.length,
        typed: handBack.typed,
        noted: handBack.noted,

        // the write of the result itself may have failed since it was built
        failures: [...handBack.failures, ...logFailures],
      }),
    );

    const listMessage: SessionMessage = {
      role: 'user',
      text: `<system-reminder>\n${list.text}\n</system-reminder>`,
      toolUses: [],
    };

    // the first message is the summary
    return { ...result, messages: [...messages.slice(0, 1), listMessage, ...messages.slice(1)] };
  } catch (error) {
    // whatever fails, the compaction still finishes with its summary
    const failure = buildFailure('insert', error);

    $.ui.log(`mindbutter: ${failure.step} failed; ${failure.reason}`, { to: 'debug' });

    await writeRecord(finishRecord([failure]));

    return { ...result, messages };
  }
}

interface Place {
  readonly transcriptPath: string | null;
  readonly sessionDir: string | null;
}

// Where this session's transcript is and where its log goes. Either reads as null when the host
// can't say.
async function readPlace($: ModAPI): Promise<Place> {
  let transcriptPath: string | null = null;
  let sessionDir: string | null = null;

  try {
    const info = await $.session.info();

    transcriptPath = info.transcriptPath;
  } catch {
    transcriptPath = null;
  }

  try {
    const xdgStateHome = await $.env.get('XDG_STATE_HOME');
    const home = await $.env.get('HOME');

    const stateDir = resolveStateDir(xdgStateHome, home);

    sessionDir = stateDir === null ? null : `${stateDir}/${await $.session.id()}`;
  } catch {
    sessionDir = null;
  }

  return { transcriptPath, sessionDir };
}

function dropLists(messages: readonly SessionMessage[]): SessionMessage[] {
  return messages.filter((message) => !isEarlierList(message));
}

// What a compaction that hands nothing back logs of a cut list: no message came back by any step.
function buildCutDetails(cut: CutDetails | null, isInstalled: boolean): CutDetails | null {
  return cut === null || isInstalled
    ? cut
    : { ...cut, changesOfMind: 0, newest: 0, scored: 0, returnedBy: [] };
}

interface ListedMessages {
  readonly returnedIDs: readonly string[];
  readonly leftOut: readonly LeftOutMessage[];
}

function collectLeftOut(
  list: ListedMessages | null,
  isPrecompute: boolean,
): readonly LeftOutMessage[] {
  if (list === null) {
    return [];
  }

  if (isPrecompute) {
    const ids = [...list.leftOut.map((left) => left.id), ...list.returnedIDs];

    return ids.map((id) => ({ id, step: 'precompute' }));
  }

  return list.leftOut;
}
