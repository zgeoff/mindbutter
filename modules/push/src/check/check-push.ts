import type { DecisionID } from '@mindbutter/decisions';
import type {
  CheckInput,
  CheckResult,
  DecisionText,
  LoggedCheck,
  PushDeps,
  TranscriptRange,
} from '../types.ts';
import { collectPushPlan } from './collect-push-plan.ts';
import type { PlannedMatch } from './collect-push-plan.ts';
import { formatPush } from './format-push.ts';
import { readWhere } from './read-where.ts';

// A check whose cursor moved under it reads again from the new cursor, this many times at most.
const MAX_ATTEMPTS = 3;

// A match left `prepared` goes out again at a later check for this long.
const PREPARED_WINDOW_MS = 10 * 60 * 1000;

// A hook prints a push within a second of its start, so a match prepared this recently may still be
// on its way, and no other check pushes it.
const IN_FLIGHT_MS = 1000;

// Matches the new text against the trigger phrases of the decisions that hold where the caller runs,
// logs the check, and moves the session's cursor. The prompt moment adds the owner's message to the
// agent's text since the cursor. The text to push is null when the session already got every match.
export async function checkPush(deps: PushDeps, input: CheckInput): Promise<CheckResult> {
  const where = await readWhere(deps.workspace, input);

  const checkID = deps.newCheckID();

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const atMs = deps.clock.now();

    const read = await readNewText(deps, input);
    const stored = await deps.store.readHistory(input.sessionID, atMs - PREPARED_WINDOW_MS);

    // A match prepared in the last second may still be on its way to the agent, so only an older
    // one goes out again.
    const history = {
      ...stored,
      prepared: stored.prepared.filter((entry) => entry.atMs <= atMs - IN_FLIGHT_MS),
    };

    const matches =
      read.texts.length === 0 && history.prepared.length === 0
        ? []
        : await deps.store.matchTriggers(
            read.texts,
            where,
            history.prepared.map((entry) => entry.decisionID),
          );

    const planned = collectPushPlan(matches, history);

    const pushedTexts = await readPushedTexts(deps, planned);

    // A decision that changed since it matched is left out of the push and the log.
    const plan = planned.filter(
      (entry) => entry.outcome !== 'prepared' || pushedTexts.has(entry.match.decisionID),
    );

    const check: LoggedCheck = {
      checkID,
      atMs,
      sessionID: input.sessionID,
      cwd: input.cwd,
      moment: input.moment,
      source: read.source,
      promptAt: read.promptAt,
      matches: plan.map((entry) => ({
        decisionID: entry.match.decisionID,
        version: entry.match.version,
        phrase: entry.phrase,
        outcome: entry.outcome,
      })),
    };

    const committed = await deps.store.commitCheck(check, {
      expectedCursor: read.cursor,
      inFlightSinceMs: atMs - IN_FLIGHT_MS,
    });

    if (committed.kind === 'committed') {
      const pushed = committed.matches.flatMap((match) => {
        const text = pushedTexts.get(match.decisionID);

        return match.outcome === 'prepared' && text !== undefined
          ? [{ text, phrase: match.phrase }]
          : [];
      });

      return {
        checkID,
        context: pushed.length === 0 ? null : formatPush(pushed),
        pushed: pushed.map((entry) => entry.text.decisionID),
      };
    }
  }

  return { checkID, context: null, pushed: [] };
}

interface NewText {
  readonly cursor: number | null;
  readonly texts: readonly string[];
  readonly source: TranscriptRange | null;
  readonly promptAt: number | null;
}

// The text to check: the owner's message on the prompt moment, then the agent's text since the
// cursor. With no transcript, only the owner's message, and no cursor.
async function readNewText(deps: PushDeps, input: CheckInput): Promise<NewText> {
  const prompt = input.moment === 'prompt' && input.prompt !== null ? [input.prompt] : [];
  const path = input.transcriptPath;

  if (path === null) {
    return { cursor: null, texts: prompt, source: null, promptAt: null };
  }

  const cursor = await deps.store.readCursor(input.sessionID, path);
  const read = await deps.transcript.readAgentText(path, cursor);

  // A transcript that isn't there yet, as at a session's first prompt, gets the message at 0.
  const size = read.kind === 'read' ? read.size : 0;

  return {
    cursor,
    texts: read.kind === 'read' ? [...prompt, ...read.texts] : prompt,
    source: {
      transcriptPath: path,
      from: read.kind === 'read' ? read.from : cursor,
      to: read.kind === 'read' ? read.to : cursor,
    },
    promptAt: input.moment === 'prompt' ? size : null,
  };
}

// The text of each decision the plan pushes, read only for those.
async function readPushedTexts(
  deps: PushDeps,
  plan: readonly PlannedMatch[],
): Promise<Map<DecisionID, DecisionText>> {
  const versions = plan
    .filter((entry) => entry.outcome === 'prepared')
    .map((entry) => ({ decisionID: entry.match.decisionID, version: entry.match.version }));

  const texts = versions.length === 0 ? [] : await deps.store.readDecisionTexts(versions);

  return new Map(texts.map((text) => [text.decisionID, text]));
}
