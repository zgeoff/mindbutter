import { expect } from 'bun:test';
import type { LoggedMatch } from '../types.ts';
import { buildMockCommitGuard } from './build-mock-commit-guard.ts';
import { buildMockLoggedCheck } from './build-mock-logged-check.ts';
import type { PushStoreHarness } from './resolve-push-store-contract.ts';

type ContractCase = readonly [title: string, check: (harness: PushStoreHarness) => Promise<void>];

const SESSION = 'session-1';

// The cases of the PushStore contract about the commit guard: a commit logs `already-pushed` for a
// version that another check of the session is pushing or a hook already printed.
export function resolvePushGuardContract(): ContractCase[] {
  return [
    [
      'logs a match already-pushed when another check of the session prepared it since the guard time',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_rival',
            sessionID: SESSION,
            source: {
              transcriptPath: '/home/ada/.claude/projects/kite/session-1/agent-1.jsonl',
              from: 0,
              to: 120,
            },
            atMs: 1_000_000,
            matches: [buildMatch('dec_1', 'prepared'), buildMatch('dec_2', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_late',
            sessionID: SESSION,
            source: {
              transcriptPath: '/home/ada/.claude/projects/kite/session-1.jsonl',
              from: 0,
              to: 120,
            },
            atMs: 1_000_500,
            matches: [buildMatch('dec_1', 'prepared'), buildMatch('dec_3', 'prepared')],
          }),
          buildMockCommitGuard({ inFlightSinceMs: 999_500 }),
        );

        const [late] = await harness.pushStore.readChecks({ limit: 1 });

        expect([committed, late?.matches]).toStrictEqual([
          {
            kind: 'committed',
            matches: [buildMatch('dec_1', 'already-pushed'), buildMatch('dec_3', 'prepared')],
          },
          [buildMatch('dec_1', 'already-pushed'), buildMatch('dec_3', 'prepared')],
        ]);
      },
    ],
    [
      'prepares a match again that another check prepared before the guard time, or for another session',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_old',
            sessionID: SESSION,
            source: {
              transcriptPath: '/home/ada/.claude/projects/kite/session-1/agent-1.jsonl',
              from: 0,
              to: 120,
            },
            atMs: 1_000_000,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_other',
            sessionID: 'session-2',
            source: {
              transcriptPath: '/home/ada/.claude/projects/kite/session-1.jsonl',
              from: 0,
              to: 120,
            },
            atMs: 1_002_000,
            matches: [buildMatch('dec_2', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_new',
            sessionID: SESSION,
            source: {
              transcriptPath: '/home/ada/.claude/projects/kite/session-1.jsonl',
              from: 0,
              to: 120,
            },
            atMs: 1_002_000,
            matches: [buildMatch('dec_1', 'prepared'), buildMatch('dec_2', 'prepared')],
          }),
          buildMockCommitGuard({ inFlightSinceMs: 1_001_000 }),
        );

        expect(committed).toStrictEqual({
          kind: 'committed',
          matches: [buildMatch('dec_1', 'prepared'), buildMatch('dec_2', 'prepared')],
        });
      },
    ],
    [
      'logs a match already-pushed when a hook reported its version printed since the session start',
      async (harness) => {
        await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_first',
            sessionID: SESSION,
            source: {
              transcriptPath: '/home/ada/.claude/projects/kite/session-1/agent-1.jsonl',
              from: 0,
              to: 120,
            },
            atMs: 1_000_000,
            matches: [buildMatch('dec_1', 'prepared')],
          }),
          buildMockCommitGuard(),
        );

        await harness.pushStore.markDelivered('chk_first');

        const committed = await harness.pushStore.commitCheck(
          buildMockLoggedCheck({
            checkID: 'chk_second',
            sessionID: SESSION,
            source: {
              transcriptPath: '/home/ada/.claude/projects/kite/session-1.jsonl',
              from: 0,
              to: 120,
            },
            atMs: 5_000_000,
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
  ];
}

function buildMatch(decisionID: string, outcome: LoggedMatch['outcome']): LoggedMatch {
  return { decisionID, version: 1, phrase: 'release notes', outcome };
}
