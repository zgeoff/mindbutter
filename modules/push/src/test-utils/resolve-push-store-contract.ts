import { expect } from 'bun:test';
import type { DecisionStore, Where, WorkspaceRead } from '@mindbutter/decisions';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import invariant from 'tiny-invariant';
import type { LoggedMatch, PushStore } from '../types.ts';
import { buildMockLoggedCheck } from './build-mock-logged-check.ts';

// The decisions a PushStore reads, and the store on them.
export interface PushStoreHarness {
  readonly pushStore: PushStore;
  readonly decisionStore: DecisionStore;
}

type ContractCase = readonly [title: string, check: (harness: PushStoreHarness) => Promise<void>];

const where: Where = {
  repo: 'github.com/acme/kite',
  branch: 'retry-queue',
  sessionID: 'session-1',
};

const SESSION = 'session-1';
const PATH = '/home/ada/.claude/projects/kite/session-1.jsonl';
const MINUTE_MS = 60 * 1000;

// The checks that every PushStore adapter passes, the in-memory fake and store-sqlite alike. Each
// adapter's test runs every case on a store that holds no decision and no check. The stemming cases
// are in the store-sqlite test alone, because the fake only lower-cases.
export function resolvePushStoreContract(): ContractCase[] {
  return [
    [
      'matches a phrase whose words stand in the text in order, whatever their case',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ triggers: ['changelog entry'] });

        const matches = await harness.pushStore.matchTriggers(
          ['Please add a Changelog Entry for the retry change'],
          where,
          [],
        );

        expect(matches.map((match) => [match.decisionID, match.phrases])).toStrictEqual([
          ['dec_1', ['changelog entry']],
        ]);
      },
    ],
    [
      'reads back the version, title, text, reason and recording time of a match',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({
          title: 'Release notes name each change',
          decision: 'List each change a user can see.',
          why: 'Users read the notes to decide.',
          triggers: ['release notes'],
        });

        const matches = await harness.pushStore.matchTriggers(
          ['write the release notes'],
          where,
          [],
        );

        expect(matches).toStrictEqual([
          {
            decisionID: 'dec_1',
            version: 1,
            title: 'Release notes name each change',
            decision: 'List each change a user can see.',
            why: 'Users read the notes to decide.',
            recordedAt: expect.stringMatching(/^2026-.*Z$/u),
            triggers: ['release notes'],
            phrases: ['release notes'],
          },
        ]);
      },
    ],
    [
      'matches no phrase whose words stand apart or out of order',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ triggers: ['changelog entry'] });

        const matches = await harness.pushStore.matchTriggers(
          ['an entry for the changelog', 'the changelog has a new entry'],
          where,
          [],
        );

        expect(matches).toStrictEqual([]);
      },
    ],
    [
      'matches each text on its own, so a phrase split across two texts matches neither',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ triggers: ['changelog entry'] });

        const matches = await harness.pushStore.matchTriggers(
          ['the changelog', 'entry'],
          where,
          [],
        );

        expect(matches).toStrictEqual([]);
      },
    ],
    [
      'lists the matched phrases in the order the decision lists them',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ triggers: ['release notes', 'changelog entry', 'unused phrase'] });

        const matches = await harness.pushStore.matchTriggers(
          ['changelog entry', 'release notes'],
          where,
          [],
        );

        expect(matches.map((match) => match.phrases)).toStrictEqual([
          ['release notes', 'changelog entry'],
        ]);
      },
    ],
    [
      'leaves out a decision that holds in another repo, a retracted one and a replaced one',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ holds: 'session', sessionID: 'other-session' });
        await seed.retractedDecision({ title: 'A retracted decision' });

        const replaced = await seed.decision({ title: 'A replaced decision' });

        await seed.decision({ title: 'The replacement', replaces: [replaced.decisionID] });

        const matches = await harness.pushStore.matchTriggers(['the release notes'], where, []);

        expect(matches.map((match) => match.title)).toStrictEqual(['The replacement']);
      },
    ],
    [
      'matches a decision that holds everywhere, and one on the session of the caller',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ holds: 'everywhere' });
        await seed.decision({ holds: 'session', sessionID: SESSION });

        const matches = await harness.pushStore.matchTriggers(['the release notes'], where, []);

        expect(matches.map((match) => match.decisionID)).toStrictEqual(['dec_1', 'dec_2']);
      },
    ],
    [
      'returns a decision asked for by ID with no phrases when it holds here and matched nothing',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ triggers: ['changelog entry'] });
        await seed.decision({ triggers: [], holds: 'session', sessionID: 'other-session' });

        const matches = await harness.pushStore.matchTriggers(['nothing here'], where, [
          'dec_1',
          'dec_2',
        ]);

        expect(matches.map((match) => [match.decisionID, match.phrases])).toStrictEqual([
          ['dec_1', []],
        ]);
      },
    ],
    [
      'reads the version of a corrected decision',
      async (harness) => {
        const seed = setupSeeds(harness);

        const written = await seed.decision({ triggers: ['release notes'] });

        await harness.decisionStore.transact(async (tx) => {
          const [first] = await tx.readDecision(written.decisionID);

          invariant(first !== undefined, 'the seeded decision has a version');

          await tx.appendVersion(
            {
              ...first,
              version: 2,
              change: { kind: 'corrected', reason: 'A better title.' },
              title: 'Release notes list user-visible changes',
            },
            'hash-correction',
          );
        });

        const matches = await harness.pushStore.matchTriggers(['the release notes'], where, []);

        expect(matches.map((match) => [match.version, match.title])).toStrictEqual([
          [2, 'Release notes list user-visible changes'],
        ]);
      },
    ],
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
          buildMockLoggedCheck({ sessionID: SESSION, transcriptPath: PATH, from: 0, to: 300 }),
          0,
        );

        const cursors = [
          await harness.pushStore.readCursor(SESSION, PATH),
          await harness.pushStore.readCursor(SESSION, '/other.jsonl'),
          await harness.pushStore.readCursor('session-2', PATH),
        ];

        expect([committed, cursors]).toStrictEqual([{ kind: 'committed' }, [300, 0, 0]]);
      },
    ],
    [
      'writes nothing for a check whose cursor moved',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({ sessionID: SESSION, transcriptPath: PATH, to: 300 }),
          0,
        );

        const stale = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_stale',
            sessionID: SESSION,
            transcriptPath: PATH,
            from: 0,
            to: 500,
          }),
          0,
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
          transcriptPath: PATH,
          matches: [buildMatch('dec_1', 'prepared'), buildMatch('dec_2', 'over-cap', 3)],
        });

        await harness.pushStore.commitCheck(check, 0);

        const checks = await harness.pushStore.readChecks({ limit: 10 });

        expect(checks).toStrictEqual([check]);
      },
    ],
    [
      'turns the prepared matches of a delivered check into pushed, and leaves the other outcomes',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            transcriptPath: PATH,
            matches: [
              buildMatch('dec_1', 'prepared'),
              buildMatch('dec_2', 'already-pushed'),
              buildMatch('dec_3', 'over-cap'),
            ],
          }),
          0,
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
            transcriptPath: PATH,
            atMs: 1000,
            to: 10,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          0,
        );

        await harness.pushStore.markDelivered('chk_mock0001');

        const before = await harness.pushStore.readHistory(SESSION, 2000);

        await harness.pushStore.markSessionStart(SESSION, 1500);

        const after = await harness.pushStore.readHistory(SESSION, 2000);

        expect([before.delivered, after.delivered]).toStrictEqual([
          [{ decisionID: 'dec_1', version: 1 }],
          [],
        ]);
      },
    ],
    [
      'counts a check delivered in the millisecond of the session start as after the start',
      async (harness) => {
        await harness.pushStore.markSessionStart(SESSION, 1500);

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            transcriptPath: PATH,
            atMs: 1500,
            to: 10,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          0,
        );

        await harness.pushStore.markDelivered('chk_mock0001');

        const history = await harness.pushStore.readHistory(SESSION, 2000);

        expect(history.delivered).toStrictEqual([{ decisionID: 'dec_1', version: 1 }]);
      },
    ],
    [
      'reads the delivered versions of the asked session only',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: 'session-2',
            transcriptPath: PATH,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          0,
        );

        await harness.pushStore.markDelivered('chk_mock0001');

        const history = await harness.pushStore.readHistory(SESSION, 2_000_000_000_000);

        expect(history.delivered).toStrictEqual([]);
      },
    ],
    [
      'reads a match left prepared in the last 10 minutes, and none from before',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            sessionID: SESSION,
            transcriptPath: PATH,
            atMs: 1_000_000,
            to: 10,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          0,
        );

        const inside = await harness.pushStore.readHistory(SESSION, 1_000_000 + 9 * MINUTE_MS);
        const outside = await harness.pushStore.readHistory(SESSION, 1_000_000 + 11 * MINUTE_MS);

        expect([inside.prepared, outside.prepared]).toStrictEqual([
          [{ decisionID: 'dec_1', version: 1, phrase: 'release notes' }],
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
            transcriptPath: PATH,
            atMs: 1_000_000,
            to: 10,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          0,
        );

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_second',
            sessionID: SESSION,
            transcriptPath: PATH,
            atMs: 1_000_000 + MINUTE_MS,
            from: 10,
            to: 20,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          10,
        );

        await harness.pushStore.markDelivered('chk_second');

        const history = await harness.pushStore.readHistory(SESSION, 1_000_000 + 2 * MINUTE_MS);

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
            transcriptPath: PATH,
            atMs: 1_000_000,
            to: 10,
            matches: [{ ...buildMatch('dec_1', 'prepared'), phrase: 'older phrase' }],
          }),
          0,
        );

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_second',
            sessionID: SESSION,
            transcriptPath: PATH,
            atMs: 1_000_000 + MINUTE_MS,
            from: 10,
            to: 20,
            matches: [{ ...buildMatch('dec_1', 'prepared'), phrase: 'newer phrase' }],
          }),
          10,
        );

        const history = await harness.pushStore.readHistory(SESSION, 1_000_000 + 2 * MINUTE_MS);

        expect(history.prepared).toStrictEqual([
          { decisionID: 'dec_1', version: 1, phrase: 'newer phrase' },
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
              transcriptPath: PATH,
              atMs,
              from: index * 10,
              to: (index + 1) * 10,
            }),
            index * 10,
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
            transcriptPath: PATH,
            atMs: 1000,
            matches: [buildMatch('dec_1', 'pushed')],
          }),
          0,
        );

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_b',
            sessionID: 'session-b',
            transcriptPath: PATH,
            atMs: 2000,
            matches: [],
          }),
          0,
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

const kite: WorkspaceRead = {
  kind: 'repo',
  repo: 'github.com/acme/kite',
  branch: 'retry-queue',
};

function setupSeeds(harness: PushStoreHarness) {
  return buildDecisionSeeder({
    store: harness.decisionStore,
    workspace: buildStubWorkspace({ '/home/ada/src/kite': kite }),
    clock: createFakeClock({ startMs: 1_780_000_000_000 }),
    newDecisionID: buildCountingIDSource(),
  });
}

function buildMatch(decisionID: string, outcome: LoggedMatch['outcome'], version = 1): LoggedMatch {
  return { decisionID, version, phrase: 'release notes', outcome };
}
