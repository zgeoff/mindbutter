import type { ListInput, LoggedCheck, PushCheck, PushDeps } from '../types.ts';
import { findExcerpt } from './find-excerpt.ts';

const DEFAULT_LIMIT = 50;

// Reads the log, newest check first, and adds to each match the excerpt of the transcript around its
// phrase, or null when the transcript is gone. The owner's message of a prompt check is the first
// after the range the check read, or the last in the range when none follows.
export async function listPushes(
  deps: PushDeps,
  input: ListInput,
): Promise<{ readonly checks: PushCheck[] }> {
  const stored = await deps.store.readChecks({
    sessionID: input.sessionID,
    decisionID: input.decisionID,
    sinceMs: input.since === undefined ? undefined : Date.parse(input.since),
    matchedOnly: input.matchedOnly,
    limit: input.limit ?? DEFAULT_LIMIT,
  });

  const checks: PushCheck[] = [];

  for (const check of stored) {
    const pushCheck = await readPushCheck(deps, check);

    checks.push(pushCheck);
  }

  return { checks };
}

async function readPushCheck(deps: PushDeps, check: LoggedCheck): Promise<PushCheck> {
  const texts = await readCheckedTexts(deps, check);

  return {
    checkID: check.checkID,
    at: new Date(check.atMs).toISOString(),
    sessionID: check.sessionID,
    cwd: check.cwd,
    moment: check.moment,
    source: { transcriptPath: check.transcriptPath, from: check.from, to: check.to },
    matches: check.matches.map((match) => ({
      decisionID: match.decisionID,
      version: match.version,
      phrase: match.phrase,
      excerpt: texts === null ? null : findExcerpt(texts, match.phrase),
      outcome: match.outcome,
    })),
  };
}

// The text the check read, or null when it matched nothing or the file is gone.
async function readCheckedTexts(deps: PushDeps, check: LoggedCheck): Promise<string[] | null> {
  if (check.matches.length === 0) {
    return null;
  }

  const read = await deps.transcript.readAgentText(check.transcriptPath, check.from, check.to);

  if (read.kind === 'missing') {
    return null;
  }

  if (check.moment === 'tool') {
    return [...read.texts];
  }

  const after = await deps.transcript.readOwnerMessage(check.transcriptPath, check.to);

  const owner =
    after === null
      ? await deps.transcript.readOwnerMessage(check.transcriptPath, check.from, check.to)
      : after;

  return owner === null ? [...read.texts] : [owner, ...read.texts];
}
