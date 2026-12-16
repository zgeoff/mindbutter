import { expect } from 'bun:test';
import type { Where, WorkspaceRead } from '@mindbutter/decisions';
import { buildCountingIDSource } from '@mindbutter/decisions/test-utils/build-counting-id-source';
import { buildDecisionSeeder } from '@mindbutter/decisions/test-utils/build-decision-seeder';
import { buildStubWorkspace } from '@mindbutter/decisions/test-utils/build-stub-workspace';
import { createFakeClock } from '@zgeoff/testing/clock';
import invariant from 'tiny-invariant';
import type { PushStoreHarness } from './resolve-push-store-contract.ts';

type ContractCase = readonly [title: string, check: (harness: PushStoreHarness) => Promise<void>];

const where: Where = {
  repo: 'github.com/acme/kite',
  branch: 'retry-queue',
  sessionID: 'session-1',
};

const SESSION = 'session-1';

// The matching cases of the PushStore contract: which decisions a text matches, and the text of a
// version that is still current. The fake only lower-cases, so every phrase here matches word for
// word.
export function resolvePushMatchContract(): ContractCase[] {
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
      'reads back the version, recording time and word counts of a match',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({ triggers: ['release notes', 'changelog'] });

        const matches = await harness.pushStore.matchTriggers(
          ['write the release notes'],
          where,
          [],
        );

        expect(matches).toStrictEqual([
          {
            decisionID: 'dec_1',
            version: 1,
            recordedAt: expect.stringMatching(/^2026-.*Z$/u),
            wordCounts: new Map([
              ['release notes', 2],
              ['changelog', 1],
            ]),
            phrases: ['release notes'],
          },
        ]);
      },
    ],
    [
      'reads the title, text and reason of a current version',
      async (harness) => {
        const seed = setupSeeds(harness);

        await seed.decision({
          title: 'Release notes name each change',
          decision: 'List each change a user can see.',
          why: 'Users read the notes to decide.',
        });

        const texts = await harness.pushStore.readDecisionTexts([
          { decisionID: 'dec_1', version: 1 },
        ]);

        expect(texts).toStrictEqual([
          {
            decisionID: 'dec_1',
            version: 1,
            title: 'Release notes name each change',
            decision: 'List each change a user can see.',
            why: 'Users read the notes to decide.',
          },
        ]);
      },
    ],
    [
      'reads no text for a version that was retracted, replaced or corrected since it matched',
      async (harness) => {
        const seed = setupSeeds(harness);

        const retracted = await seed.decision({ title: 'Retracted', triggers: ['release notes'] });
        const replaced = await seed.decision({ title: 'Replaced', triggers: ['release notes'] });
        const corrected = await seed.decision({ title: 'Corrected', triggers: ['release notes'] });
        const matches = await harness.pushStore.matchTriggers(['the release notes'], where, []);

        await harness.decisionStore.transact(async (tx) => {
          const [first] = await tx.readDecision(retracted.decisionID);
          const [third] = await tx.readDecision(corrected.decisionID);

          invariant(first !== undefined && third !== undefined, 'the seeded decisions exist');

          await tx.appendVersion(
            { ...first, version: 2, change: { kind: 'retracted', reason: 'Wrong.' } },
            'hash-retraction',
          );

          await tx.appendVersion(
            { ...third, version: 2, change: { kind: 'corrected', reason: 'Better.' } },
            'hash-correction',
          );
        });

        await seed.decision({ triggers: ['release notes'], replaces: [replaced.decisionID] });

        const texts = await harness.pushStore.readDecisionTexts(
          matches.map((match) => ({ decisionID: match.decisionID, version: match.version })),
        );

        expect([matches.length, texts]).toStrictEqual([3, []]);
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
        const replacement = await seed.decision({ replaces: [replaced.decisionID] });
        const matches = await harness.pushStore.matchTriggers(['the release notes'], where, []);

        expect(matches.map((match) => match.decisionID)).toStrictEqual([replacement.decisionID]);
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

        expect(matches.map((match) => match.version)).toStrictEqual([2]);
      },
    ],
    [
      'finds where a phrase matches in the first text that holds it, whatever its case',
      async (harness) => {
        const span = await harness.pushStore.readPhraseSpan(
          ['nothing here', 'Paint the Blue Door now'],
          'blue door',
        );

        expect(span).toStrictEqual({ textIndex: 1, start: 10, end: 19 });
      },
    ],
    [
      'finds no phrase in a longer word, and none for a phrase with no words',
      async (harness) => {
        const spans = [
          await harness.pushStore.readPhraseSpan(['we opened the blue doorway'], 'blue door'),
          await harness.pushStore.readPhraseSpan(['anything --- here'], '---'),
          await harness.pushStore.readPhraseSpan([], 'blue door'),
        ];

        expect(spans).toStrictEqual([null, null, null]);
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
