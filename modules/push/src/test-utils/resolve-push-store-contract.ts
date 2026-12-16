import { expect } from 'bun:test';
import type { DecisionStore } from '@mindbutter/decisions';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import type { LoggedMatch, PushStore } from '../types.ts';
import { buildMockCommitGuard } from './build-mock-commit-guard.ts';
import { buildMockLoggedCheck } from './build-mock-logged-check.ts';
import { resolvePushGuardContract } from './resolve-push-guard-contract.ts';
import { resolvePushMatchContract } from './resolve-push-match-contract.ts';

// The decisions a PushStore reads, and the store on them.
export interface PushStoreHarness {
  readonly pushStore: PushStore;
  readonly decisionStore: DecisionStore;
}

type ContractCase = readonly [title: string, check: (harness: PushStoreHarness) => Promise<void>];

const SESSION = 'session-1';
const PATH = '/home/ada/.claude/projects/kite/session-1.jsonl';
const MINUTE_MS = 60 * 1000;
const WRITTEN_AT_MS = 1_780_000_000_000;

// The checks that every PushStore adapter passes, the in-memory fake and store-sqlite alike: the
// matching cases, then the log's. Each adapter's test runs every case on a store that holds no
// decision and no check. The stemming cases are in the store-sqlite test alone.
export function resolvePushStoreContract(): ContractCase[] {
  return [
    ...resolvePushMatchContract(),
    ...resolvePushGuardContract(),
    [
      'reads cursor 0 for a session and transcript with no check',
      async (harness) => {
        const cursor = await harness.pushStore.readCursor(SESSION, PATH);

        expect(cursor).toBe(0);
      },
    ],
    [
      'moves the cursor of the session and transcript to the end of a committed check',
      async (harness) => {
        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 300 },
          }),
          buildMockCommitGuard(),
        );

        const cursors = [
          await harness.pushStore.readCursor(SESSION, PATH),
          await harness.pushStore.readCursor(SESSION, '/other.jsonl'),
          await harness.pushStore.readCursor('session-2', PATH),
        ];

        expect([committed, cursors]).toStrictEqual([
          { kind: 'committed', matches: [] },
          [300, 0, 0],
        ]);
      },
    ],
    [
      'writes nothing for a check whose cursor moved',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 300 },
          }),
          buildMockCommitGuard(),
        );

        const stale = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_stale',
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 500 },
          }),
          buildMockCommitGuard(),
        );

        const checks = await harness.pushStore.readChecks({ limit: 10 });

        expect([
          stale,
          await harness.pushStore.readCursor(SESSION, PATH),
          checks.length,
        ]).toStrictEqual([{ kind: 'cursor-moved' }, 300, 1]);
      },
    ],
    [
      'reads back a committed check with each of its matches',
      async (harness) => {
        const check = buildMockLoggedCheck({
          sessionID: SESSION,
          source: { transcriptPath: PATH, from: 0, to: 120 },
          matches: [buildMatch('dec_1', 'prepared'), buildMatch('dec_2', 'over-cap', 3)],
        });

        await harness.pushStore.commitCheck(check, buildMockCommitGuard());

        const checks = await harness.pushStore.readChecks({ limit: 10 });

        expect(checks).toStrictEqual([check]);
      },
    ],
    [
      'commits a prompt check with no transcript and moves no cursor, and keeps a prompt offset',
      async (harness) => {
        const none = buildMockLoggedCheck({
          checkID: 'chk_none',
          sessionID: SESSION,
          moment: 'prompt',
          source: null,
          matches: [buildMatch('dec_1', 'prepared')],
        });

        const withOffset = buildMockLoggedCheck({
          checkID: 'chk_offset',
          sessionID: SESSION,
          moment: 'prompt',
          source: { transcriptPath: PATH, from: 0, to: 300 },
          promptAt: 340,
        });

        await harness.pushStore.commitCheck(none, buildMockCommitGuard({ expectedCursor: null }));
        await harness.pushStore.commitCheck(withOffset, buildMockCommitGuard());

        const checks = await harness.pushStore.readChecks({ limit: 10 });

        expect([checks, await harness.pushStore.readCursor(SESSION, PATH)]).toStrictEqual([
          [withOffset, none],
          300,
        ]);
      },
    ],
    [
      'turns the prepared matches of a delivered check into pushed, and leaves the other outcomes',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 120 },
            matches: [
              buildMatch('dec_1', 'prepared'),
              buildMatch('dec_2', 'already-pushed'),
              buildMatch('dec_3', 'over-cap'),
            ],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.markDelivered('chk_mock0001');

        const [check] = await harness.pushStore.readChecks({ limit: 10 });

        expect(check?.matches.map((match) => match.outcome)).toStrictEqual([
          'pushed',
          'already-pushed',
          'over-cap',
        ]);
      },
    ],
    [
      'changes nothing when it marks an unknown check delivered',
      async (harness) => {
        await harness.pushStore.markDelivered('chk_unknown');

        const checks = await harness.pushStore.readChecks({ limit: 10 });

        expect(checks).toStrictEqual([]);
      },
    ],
    [
      'reads the versions delivered in a session since its last start',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 10 },
            atMs: 1000,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.markDelivered('chk_mock0001');

        const before = await harness.pushStore.readHistory(SESSION, 0);

        await harness.pushStore.markSessionStart(SESSION, 1500);

        const after = await harness.pushStore.readHistory(SESSION, 0);

        expect([before.delivered, after.delivered]).toStrictEqual([
          [{ decisionID: 'dec_1', version: 1 }],
          [],
        ]);
      },
    ],
    [
      'counts a check committed after the session start as after it, in the same millisecond',
      async (harness) => {
        await harness.pushStore.markSessionStart(SESSION, 1500);

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 10 },
            atMs: 1500,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.markDelivered('chk_mock0001');

        const history = await harness.pushStore.readHistory(SESSION, 0);

        expect(history.delivered).toStrictEqual([{ decisionID: 'dec_1', version: 1 }]);
      },
    ],
    [
      'counts a check committed before the session start as before it, in the same millisecond',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 10 },
            atMs: 1500,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.markDelivered('chk_mock0001');
        await harness.pushStore.markSessionStart(SESSION, 1500);

        const history = await harness.pushStore.readHistory(SESSION, 0);

        expect(history.delivered).toStrictEqual([]);
      },
    ],
    [
      'reads the delivered versions of the asked session only',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: 'session-2',
            source: { transcriptPath: PATH, from: 0, to: 120 },
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.markDelivered('chk_mock0001');

        const history = await harness.pushStore.readHistory(SESSION, 0);

        expect(history.delivered).toStrictEqual([]);
      },
    ],
    [
      'reads a match left prepared at or after the time asked for, and none from before',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 10 },
            atMs: 1_000_000,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        const inside = await harness.pushStore.readHistory(SESSION, 1_000_000);
        const outside = await harness.pushStore.readHistory(SESSION, 1_000_001);

        expect([inside.prepared, outside.prepared]).toStrictEqual([
          [{ decisionID: 'dec_1', version: 1, phrase: 'release notes', atMs: 1_000_000 }],
          [],
        ]);
      },
    ],
    [
      'reads no prepared match for a version a later check delivered',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_first',
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 10 },
            atMs: 1_000_000,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_second',
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 10, to: 20 },
            atMs: 1_000_000 + MINUTE_MS,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard({ expectedCursor: 10 }),
        );

        await harness.pushStore.markDelivered('chk_second');

        const history = await harness.pushStore.readHistory(SESSION, 0);

        expect([history.delivered, history.prepared]).toStrictEqual([
          [{ decisionID: 'dec_1', version: 1 }],
          [],
        ]);
      },
    ],
    [
      'reads one prepared match for each decision, the newest first',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_first',
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 10 },
            atMs: 1_000_000,
            matches: [{ ...buildMatch('dec_1', 'prepared'), phrase: 'older phrase' }],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_second',
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 10, to: 20 },
            atMs: 1_000_000 + MINUTE_MS,
            matches: [{ ...buildMatch('dec_1', 'prepared'), phrase: 'newer phrase' }],
          }),
          buildMockCommitGuard({ expectedCursor: 10 }),
        );

        const history = await harness.pushStore.readHistory(SESSION, 0);

        expect(history.prepared).toStrictEqual([
          { decisionID: 'dec_1', version: 1, phrase: 'newer phrase', atMs: 1_000_000 + MINUTE_MS },
        ]);
      },
    ],
    [
      'logs a match already-pushed for a version its session wrote, when the session has no start',
      async (harness) => {
        await seedDecisionOf(harness, SESSION);

        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 120 },
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        expect(committed).toStrictEqual({
          kind: 'committed',
          matches: [buildMatch('dec_1', 'already-pushed')],
        });
      },
    ],
    [
      'logs a match already-pushed for a version its session wrote since its last start',
      async (harness) => {
        await harness.pushStore.markSessionStart(SESSION, WRITTEN_AT_MS - MINUTE_MS);

        await seedDecisionOf(harness, SESSION);

        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 120 },
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        expect(committed).toStrictEqual({
          kind: 'committed',
          matches: [buildMatch('dec_1', 'already-pushed')],
        });
      },
    ],
    [
      'prepares a match for a version its session wrote before its last start',
      async (harness) => {
        await seedDecisionOf(harness, SESSION);

        await harness.pushStore.markSessionStart(SESSION, WRITTEN_AT_MS + MINUTE_MS);

        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 120 },
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        expect(committed).toStrictEqual({
          kind: 'committed',
          matches: [buildMatch('dec_1', 'prepared')],
        });
      },
    ],
    [
      'prepares a match for a version another session wrote',
      async (harness) => {
        await seedDecisionOf(harness, 'session-2');

        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            source: { transcriptPath: PATH, from: 0, to: 120 },
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        expect(committed).toStrictEqual({
          kind: 'committed',
          matches: [buildMatch('dec_1', 'prepared')],
        });
      },
    ],
    [
      'reads a version its session wrote since its last start as delivered, and none from before it',
      async (harness) => {
        await harness.pushStore.markSessionStart(SESSION, WRITTEN_AT_MS - MINUTE_MS);

        await seedDecisionOf(harness, SESSION);

        const since = await harness.pushStore.readHistory(SESSION, 0);

        await harness.pushStore.markSessionStart(SESSION, WRITTEN_AT_MS + MINUTE_MS);

        const after = await harness.pushStore.readHistory(SESSION, 0);

        expect([since.delivered, after.delivered]).toStrictEqual([
          [{ decisionID: 'dec_1', version: 1 }],
          [],
        ]);
      },
    ],
    [
      'reads the checks newest first, cut at the limit',
      async (harness) => {
        for (const [index, atMs] of [3000, 1000, 2000].entries()) {
          await harness.pushStore.commitCheck(
            buildMockLoggedCheck({
              checkID: `chk_${index}`,
              sessionID: SESSION,
              source: { transcriptPath: PATH, from: index * 10, to: (index + 1) * 10 },
              atMs,
            }),
            buildMockCommitGuard({ expectedCursor: index * 10 }),
          );
        }

        const checks = await harness.pushStore.readChecks({ limit: 2 });

        expect(checks.map((check) => check.checkID)).toStrictEqual(['chk_0', 'chk_2']);
      },
    ],
    [
      'filters the checks by session, decision, time and whether they matched',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_a',
            sessionID: 'session-a',
            source: { transcriptPath: PATH, from: 0, to: 120 },
            atMs: 1000,
            matches: [buildMatch('dec_1', 'pushed')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_b',
            sessionID: 'session-b',
            source: { transcriptPath: PATH, from: 0, to: 120 },
            atMs: 2000,
            matches: [],
          }),
          buildMockCommitGuard(),
        );

        const bySession = await harness.pushStore.readChecks({ limit: 10, sessionID: 'session-b' });
        const byDecision = await harness.pushStore.readChecks({ limit: 10, decisionID: 'dec_1' });
        const bySince = await harness.pushStore.readChecks({ limit: 10, sinceMs: 1500 });
        const byMatched = await harness.pushStore.readChecks({ limit: 10, matchedOnly: true });

        expect(
          [bySession, byDecision, bySince, byMatched].map((checks) =>
            checks.map((check) => check.checkID),
          ),
        ).toStrictEqual([['chk_b'], ['chk_a'], ['chk_b'], ['chk_a']]);
      },
    ],
  ];
}

function buildMatch(decisionID: string, outcome: LoggedMatch['outcome'], version = 1): LoggedMatch {
  return { decisionID, version, phrase: 'release notes', outcome };
}

// Records dec_1 at WRITTEN_AT_MS, written by the session.
async function seedDecisionOf(harness: PushStoreHarness, sessionID: string): Promise<void> {
  const seed = buildDecisionSeeder({
    store: harness.decisionStore,
    workspace: buildStubWorkspace({
      '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'retry-queue' },
    }),
    clock: createFakeClock({ startMs: WRITTEN_AT_MS }),
    newDecisionID: buildCountingIDSource(),
  });

  await seed.decision({ sessionID });
}
