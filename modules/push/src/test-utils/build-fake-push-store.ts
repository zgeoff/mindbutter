import type { DecisionStore } from '@mindbutter/decisions';
import { buildTriggerIndex } from '../match/build-trigger-index.ts';
import { readDecisionTexts } from '../match/read-decision-texts.ts';
import type { LoggedCheck, PushHistory, PushListQuery, PushStore } from '../types.ts';
import { buildLowercaseTokenizer } from './build-lowercase-tokenizer.ts';
import { findLowercaseSpan } from './find-lowercase-span.ts';

// The in-memory second adapter of PushStore, on the decisions of the DecisionStore it is given. It
// matches lower-cased words with no stemming, so the stemming tests run only against store-sqlite.
export function buildFakePushStore(decisions: Pick<DecisionStore, 'readSnapshot'>): PushStore {
  const checks: LoggedCheck[] = [];

  const cursors = new Map<string, number>();
  const starts = new Map<string, number[]>();

  const triggers = buildTriggerIndex(buildLowercaseTokenizer());

  // The fake reads every decision again before each read, as it has no write to follow.
  const refresh = async () => {
    const latest = await decisions.readSnapshot((snapshot) => snapshot.readLatest());

    await triggers.update(latest);
  };

  return {
    matchTriggers: async (texts, where, alsoDecisionIDs) => {
      await refresh();

      return triggers.match(texts, where, alsoDecisionIDs);
    },
    readDecisionTexts: async (versions) => {
      await refresh();

      return readDecisionTexts(
        decisions,
        versions.filter((version) => triggers.isCurrent(version.decisionID, version.version)),
      );
    },
    readPhraseSpan: (texts, phrase) => Promise.resolve(findLowercaseSpan(texts, phrase)),
    readCursor: (sessionID, transcriptPath) =>
      Promise.resolve(cursors.get(buildCursorKey(sessionID, transcriptPath)) ?? 0),
    readHistory: (sessionID, nowMs) => {
      const sessionChecks = checks.filter((check) => check.sessionID === sessionID);
      const lastStartMs = Math.max(-1, ...(starts.get(sessionID) ?? []));

      return Promise.resolve(collectHistory(sessionChecks, lastStartMs, nowMs));
    },
    commitCheck: (check, expectedCursor) => {
      const key = buildCursorKey(check.sessionID, check.transcriptPath);

      if ((cursors.get(key) ?? 0) !== expectedCursor) {
        return Promise.resolve({ kind: 'cursor-moved' });
      }

      checks.push(structuredClone(check));
      cursors.set(key, check.to);

      return Promise.resolve({ kind: 'committed' });
    },
    markDelivered: (checkID) => {
      const index = checks.findIndex((check) => check.checkID === checkID);
      const held = checks[index];

      if (held !== undefined) {
        checks[index] = { ...held, matches: held.matches.map((match) => markPushed(match)) };
      }

      return Promise.resolve();
    },
    markSessionStart: (sessionID, atMs) => {
      starts.set(sessionID, [...(starts.get(sessionID) ?? []), atMs]);

      return Promise.resolve();
    },
    readChecks: (query) => Promise.resolve(collectChecks(checks, query)),
  };
}

function buildCursorKey(sessionID: string, transcriptPath: string): string {
  return JSON.stringify([sessionID, transcriptPath]);
}

// A match left `prepared` counts toward a re-push for this long.
const PREPARED_WINDOW_MS = 10 * 60 * 1000;

function collectHistory(
  sessionChecks: readonly LoggedCheck[],
  lastStartMs: number,
  nowMs: number,
): PushHistory {
  const since = sessionChecks.filter((check) => check.atMs >= lastStartMs);
  const matches = since.flatMap((check) => check.matches);

  const delivered = matches
    .filter((match) => match.outcome === 'pushed')
    .map((match) => ({ decisionID: match.decisionID, version: match.version }));

  const deliveredKeys = new Set(delivered.map((entry) => `${entry.decisionID}@${entry.version}`));

  const fresh = since
    .filter((check) => check.atMs >= nowMs - PREPARED_WINDOW_MS)
    .toSorted((left, right) => right.atMs - left.atMs);

  const prepared = new Map<string, PushHistory['prepared'][number]>();

  for (const match of fresh.flatMap((check) => check.matches)) {
    const key = `${match.decisionID}@${match.version}`;

    if (
      match.outcome === 'prepared' &&
      !deliveredKeys.has(key) &&
      !prepared.has(match.decisionID)
    ) {
      prepared.set(match.decisionID, {
        decisionID: match.decisionID,
        version: match.version,
        phrase: match.phrase,
      });
    }
  }

  return { delivered, prepared: [...prepared.values()] };
}

function markPushed(match: LoggedCheck['matches'][number]): LoggedCheck['matches'][number] {
  return match.outcome === 'prepared' ? { ...match, outcome: 'pushed' } : match;
}

function collectChecks(checks: readonly LoggedCheck[], query: PushListQuery): LoggedCheck[] {
  const found = checks
    .map((check, order) => ({ check, order }))
    .filter((entry) => isListed(entry.check, query))
    .toSorted((left, right) => right.check.atMs - left.check.atMs || right.order - left.order);

  return found.slice(0, query.limit).map((entry) => structuredClone(entry.check));
}

function isListed(check: LoggedCheck, query: PushListQuery): boolean {
  return (
    (query.sessionID === undefined || check.sessionID === query.sessionID) &&
    (query.sinceMs === undefined || check.atMs >= query.sinceMs) &&
    (query.matchedOnly !== true || check.matches.length > 0) &&
    (query.decisionID === undefined ||
      check.matches.some((match) => match.decisionID === query.decisionID))
  );
}
