import type { DecisionID } from '@mindbutter/decisions';
import type { CheckInput, CheckResult, DecisionText, LoggedCheck, PushDeps } from '../types.ts';
import { collectPushPlan } from './collect-push-plan.ts';
import type { PlannedMatch } from './collect-push-plan.ts';
import { formatPush } from './format-push.ts';
import { readWhere } from './read-where.ts';

// A check whose cursor moved under it reads again from the new cursor, this many times at most.
const MAX_ATTEMPTS = 3;

// Matches the new text against the trigger phrases of the decisions that hold where the caller runs,
// logs the check, and moves the session's cursor. The prompt moment adds the owner's message to the
// agent's text since the cursor. The text to push is null when the session already got every match.
export async function checkPush(deps: PushDeps, input: CheckInput): Promise<CheckResult> {
  const where = await readWhere(deps.workspace, input);

  const checkID = deps.newCheckID();

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const atMs = deps.clock.now();

    const cursor = await deps.store.readCursor(input.sessionID, input.transcriptPath);
    const read = await deps.transcript.readAgentText(input.transcriptPath, cursor);
    const stored = await deps.store.readHistory(input.sessionID, atMs);

    // A check that retries lost the cursor to a check that is still delivering its matches, so it
    // leaves the matches that check prepared to the next one.
    const history = attempt === 0 ? stored : { ...stored, prepared: [] };
    const agentTexts = read.kind === 'read' ? read.texts : [];

    const texts =
      input.moment === 'prompt' && input.prompt !== null
        ? [input.prompt, ...agentTexts]
        : agentTexts;

    const matches =
      texts.length === 0 && history.prepared.length === 0
        ? []
        : await deps.store.matchTriggers(
            texts,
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
      transcriptPath: input.transcriptPath,
      from: read.kind === 'read' ? read.from : cursor,
      to: read.kind === 'read' ? read.to : cursor,
      matches: plan.map((entry) => ({
        decisionID: entry.match.decisionID,
        version: entry.match.version,
        phrase: entry.phrase,
        outcome: entry.outcome,
      })),
    };

    const committed = await deps.store.commitCheck(check, cursor);

    if (committed.kind === 'committed') {
      const pushed = plan.flatMap((entry) => {
        const text = pushedTexts.get(entry.match.decisionID);

        return entry.outcome === 'prepared' && text !== undefined
          ? [{ text, phrase: entry.phrase }]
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
