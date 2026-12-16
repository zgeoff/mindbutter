import type { DecisionStore } from '@mindbutter/decisions';
import { buildTriggerIndex } from '../match/build-trigger-index.ts';
import { readDecisionTexts } from '../match/read-decision-texts.ts';
import type {
  LoggedCheck,
  PreparedMatch,
  PushHistory,
  PushListQuery,
  PushStore,
  PushedVersion,
} from '../types.ts';
import { buildLowercaseTokenizer } from './build-lowercase-tokenizer.ts';
import { findLowercaseSpan } from './find-lowercase-span.ts';

interface SessionStart {
  readonly afterCheck: number;
  readonly atMs: number;
}

// The in-memory second adapter of PushStore, on the decisions of the DecisionStore it is given. It
// matches lower-cased words with no stemming, so the stemming tests run only against store-sqlite.
export function buildFakePushStore(decisions: Pick<DecisionStore, 'readSnapshot'>): PushStore {
  const checks: LoggedCheck[] = [];

  const cursors = new Map<string, number>();

  // For each session, how many checks the log held when it last started, and when it started.
  const starts = new Map<string, SessionStart>();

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
    readHistory: async (sessionID, preparedSinceMs) => {
      const written = await readSelfWrittenVersions(
        decisions,
        sessionID,
        starts.get(sessionID)?.atMs ?? 0,
      );

      return collectHistory(collectSinceStart(checks, starts, sessionID), written, preparedSinceMs);
    },
    commitCheck: async (check, guard) => {
      // Read before the guard, so no other commit runs between the guard and the write.
      const ownVersions = await readSelfWrittenVersions(
        decisions,
        check.sessionID,
        starts.get(check.sessionID)?.atMs ?? 0,
      );

      const selfWritten = new Set(ownVersions.map((entry) => buildVersionKey(entry)));

      const key =
        check.source === null ? null : buildCursorKey(check.sessionID, check.source.transcriptPath);

      if (key !== null && (cursors.get(key) ?? 0) !== guard.expectedCursor) {
        return { kind: 'cursor-moved' };
      }

      const sinceStart = collectSinceStart(checks, starts, check.sessionID);
      const taken = collectTakenKeys(sinceStart, guard.inFlightSinceMs).union(selfWritten);

      const written: LoggedCheck = {
        ...structuredClone(check),
        matches: check.matches.map((match) =>
          match.outcome === 'prepared' && taken.has(buildVersionKey(match))
            ? { ...match, outcome: 'already-pushed' }
            : match,
        ),
      };

      checks.push(written);

      if (key !== null && check.source !== null) {
        cursors.set(key, check.source.to);
      }

      return { kind: 'committed', matches: structuredClone(written.matches) };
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
      starts.set(sessionID, { afterCheck: checks.length, atMs });

      return Promise.resolve();
    },
    readChecks: (query) => Promise.resolve(collectChecks(checks, query)),
  };
}

function buildCursorKey(sessionID: string, transcriptPath: string): string {
  return JSON.stringify([sessionID, transcriptPath]);
}

// The versions the session wrote at or after `sinceMs`.
async function readSelfWrittenVersions(
  decisions: Pick<DecisionStore, 'readSnapshot'>,
  sessionID: string,
  sinceMs: number,
): Promise<PushedVersion[]> {
  const versions = await decisions.readSnapshot(async (snapshot) => {
    const latest = await snapshot.readLatest();

    return Promise.all(latest.map((entry) => snapshot.readDecision(entry.decisionID)));
  });

  return versions
    .flat()
    .filter(
      (version) =>
        version.writer.sessionID === sessionID && Date.parse(version.writer.writtenAt) >= sinceMs,
    )
    .map((version) => ({ decisionID: version.decisionID, version: version.version }));
}

// A version the session wrote counts as delivered.
function collectHistory(
  sinceStart: readonly LoggedCheck[],
  selfWritten: readonly PushedVersion[],
  preparedSinceMs: number,
): PushHistory {
  const pushed = sinceStart
    .flatMap((check) => check.matches)
    .filter((match) => match.outcome === 'pushed')
    .map((match) => ({ decisionID: match.decisionID, version: match.version }));

  const delivered = [
    ...new Map(
      [...selfWritten, ...pushed].map((entry) => [buildVersionKey(entry), entry]),
    ).values(),
  ];

  const deliveredKeys = new Set(delivered.map((entry) => buildVersionKey(entry)));

  const newestFirst = sinceStart
    .map((check, order) => ({ check, order }))
    .filter((entry) => entry.check.atMs >= preparedSinceMs)
    .toSorted((left, right) => right.check.atMs - left.check.atMs || right.order - left.order);

  const prepared = new Map<string, PreparedMatch>();

  for (const entry of newestFirst) {
    for (const match of entry.check.matches) {
      if (
        match.outcome === 'prepared' &&
        !deliveredKeys.has(buildVersionKey(match)) &&
        !prepared.has(match.decisionID)
      ) {
        prepared.set(match.decisionID, {
          decisionID: match.decisionID,
          version: match.version,
          phrase: match.phrase,
          atMs: entry.check.atMs,
        });
      }
    }
  }

  return { delivered, prepared: [...prepared.values()] };
}

function buildVersionKey(entry: PushedVersion): string {
  return `${entry.decisionID}@${entry.version}`;
}

// The session's checks committed after its last start.
function collectSinceStart(
  checks: readonly LoggedCheck[],
  starts: ReadonlyMap<string, SessionStart>,
  sessionID: string,
): LoggedCheck[] {
  return checks
    .slice(starts.get(sessionID)?.afterCheck ?? 0)
    .filter((check) => check.sessionID === sessionID);
}

// The versions that are delivered, or prepared at or after `inFlightSinceMs`.
function collectTakenKeys(
  sinceStart: readonly LoggedCheck[],
  inFlightSinceMs: number,
): Set<string> {
  return new Set(
    sinceStart.flatMap((check) =>
      check.matches
        .filter(
          (match) =>
            match.outcome === 'pushed' ||
            (match.outcome === 'prepared' && check.atMs >= inFlightSinceMs),
        )
        .map((match) => buildVersionKey(match)),
    ),
  );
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
