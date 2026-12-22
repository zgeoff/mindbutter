import { expect } from 'bun:test';
import { buildDecisionText } from '../search/build-decision-text.ts';
import type { DecisionStore } from '../types.ts';
import { buildMockStoredVersion } from './build-mock-stored-version.ts';

type ContractCase = readonly [title: string, check: (store: DecisionStore) => Promise<void>];

const transcript = { path: '/tmp/session.jsonl', toolUseID: 'toolu_1' };

// The checks that every DecisionStore adapter passes, the in-memory fake and store-sqlite alike.
// Each adapter's test runs every case against a store that holds no decision.
export function resolveDecisionStoreContract(): ContractCase[] {
  return [
    [
      'reads an unknown decision as no versions',
      async (store) => {
        const versions = await store.readDecision('dec_unknown');

        expect(versions).toStrictEqual([]);
      },
    ],
    [
      'reads back every field of a version it appended, with no source',
      async (store) => {
        const version = buildMockStoredVersion({
          rejected: [{ option: 'a', why: 'b' }],
          replaces: ['dec_old'],
          triggers: ['release notes', 'changelog entry'],
          where: { repo: null, branch: null, sessionID: 'session-1' },
        });

        await store.transact((tx) => tx.appendVersion(version, 'hash-1'));

        const read = await store.readDecision(version.decisionID);

        expect(read).toStrictEqual([{ ...version, transcript: null }]);
      },
    ],
    [
      "reads back a correction's reason",
      async (store) => {
        const version = buildMockStoredVersion({
          change: { kind: 'corrected', reason: 'The owner said so.' },
        });

        await store.transact((tx) => tx.appendVersion(version, 'hash-1'));

        const read = await store.readDecision(version.decisionID);

        expect(read).toStrictEqual([{ ...version, transcript: null }]);
      },
    ],
    [
      'reads versions oldest first',
      async (store) => {
        await store.transact((tx) =>
          tx.appendVersion(buildMockStoredVersion({ version: 1 }), 'h1'),
        );

        await store.transact((tx) =>
          tx.appendVersion(buildMockStoredVersion({ version: 2 }), 'h2'),
        );

        const versions = await store.readDecision('dec_mock0001');

        expect(versions.map((version) => version.version)).toStrictEqual([1, 2]);
      },
    ],
    [
      'refuses a version that leaves a gap',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

        const third = store.transact((tx) =>
          tx.appendVersion(buildMockStoredVersion({ version: 3 }), 'hash-3'),
        );

        await third.catch(() => null);

        await expect(third).rejects.toThrow();
      },
    ],
    [
      'refuses a first version above 1',
      async (store) => {
        const second = store.transact((tx) =>
          tx.appendVersion(buildMockStoredVersion({ version: 2 }), 'hash-2'),
        );

        await second.catch(() => null);

        await expect(second).rejects.toThrow();
      },
    ],
    [
      "reads the latest version of every decision, recorded at version 1's time",
      async (store) => {
        const writer = buildMockStoredVersion().writer;

        await store.transact(async (tx) => {
          await tx.appendVersion(
            buildMockStoredVersion({
              decisionID: 'dec_a',
              writer: { ...writer, writtenAt: '2026-12-01T09:00:00.000Z' },
            }),
            'hash-a1',
          );

          await tx.appendVersion(
            buildMockStoredVersion({
              decisionID: 'dec_a',
              version: 2,
              title: 'Corrected title',
              change: { kind: 'corrected', reason: 'typo' },
              writer: { ...writer, writtenAt: '2026-12-02T09:00:00.000Z' },
            }),
            'hash-a2',
          );

          await tx.appendVersion(buildMockStoredVersion({ decisionID: 'dec_b' }), 'hash-b1');
        });

        const latest = await store.readLatest();

        expect(
          latest
            .toSorted((first, second) => first.decisionID.localeCompare(second.decisionID))
            .map((version) => [
              version.decisionID,
              version.version,
              version.title,
              version.recordedAt,
            ]),
        ).toStrictEqual([
          ['dec_a', 2, 'Corrected title', '2026-12-01T09:00:00.000Z'],
          ['dec_b', 1, buildMockStoredVersion().title, writer.writtenAt],
        ]);
      },
    ],
    [
      'leaves the long text out of the latest versions',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

        const [latest] = await store.readLatest();

        expect(latest).not.toContainAnyKeys(['decision', 'why', 'rejected']);
      },
    ],
    [
      'finds a write by its request hash in a later transaction',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

        const found = await store.transact((tx) => tx.readWrite('hash-1'));
        const missing = await store.transact((tx) => tx.readWrite('hash-2'));

        expect([found, missing]).toStrictEqual([
          { kind: 'recorded', decisionID: 'dec_mock0001', version: 1 },
          null,
        ]);
      },
    ],
    [
      'refuses a second write with the same request hash',
      async (store) => {
        await store.transact((tx) =>
          tx.appendVersion(buildMockStoredVersion({ decisionID: 'dec_a' }), 'hash-1'),
        );

        const second = store.transact((tx) =>
          tx.appendVersion(buildMockStoredVersion({ decisionID: 'dec_b' }), 'hash-1'),
        );

        await second.catch(() => null);

        await expect(second).rejects.toThrow();

        const other = await store.readDecision('dec_b');

        expect(other).toStrictEqual([]);
      },
    ],
    [
      'refuses a second append of the same version',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

        const second = store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-2'));

        await second.catch(() => null);

        await expect(second).rejects.toThrow();
      },
    ],
    [
      'reads its own appends inside a transaction',
      async (store) => {
        const counts = await store.transact(async (tx) => {
          await tx.appendVersion(buildMockStoredVersion(), 'hash-1');

          const versions = await tx.readDecision('dec_mock0001');
          const latest = await tx.readLatest();

          return [versions.length, latest.length];
        });

        expect(counts).toStrictEqual([1, 1]);
      },
    ],
    [
      "undoes a transaction's appends when its work throws",
      async (store) => {
        const failed = store.transact(async (tx) => {
          await tx.appendVersion(buildMockStoredVersion(), 'hash-1');

          throw new Error('the work failed');
        });

        await failed.catch(() => null);

        await expect(failed).rejects.toThrow('the work failed');

        const versions = await store.readDecision('dec_mock0001');
        const latest = await store.readLatest();

        expect([versions, latest]).toStrictEqual([[], []]);
      },
    ],
    [
      'runs overlapping transactions one after another',
      async (store) => {
        const appendNext = () =>
          store.transact(async (tx) => {
            const held = await tx.readDecision('dec_mock0001');

            await Promise.resolve();

            await tx.appendVersion(
              buildMockStoredVersion({ version: held.length + 1 }),
              `hash-${held.length + 1}`,
            );
          });

        await Promise.all([appendNext(), appendNext(), appendNext()]);

        const versions = await store.readDecision('dec_mock0001');

        expect(versions.map((version) => version.version)).toStrictEqual([1, 2, 3]);
      },
    ],
    [
      'attaches a source to a version',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
        await store.attachSource('dec_mock0001', 1, transcript);

        const [version] = await store.readDecision('dec_mock0001');

        expect(version?.transcript).toStrictEqual(transcript);
      },
    ],
    [
      'keeps the first source of a version',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
        await store.attachSource('dec_mock0001', 1, transcript);

        await store.attachSource('dec_mock0001', 1, {
          path: '/tmp/other.jsonl',
          toolUseID: 'toolu_2',
        });

        const [version] = await store.readDecision('dec_mock0001');

        expect(version?.transcript).toStrictEqual(transcript);
      },
    ],
    [
      'keeps a source attached while a transaction is open, after the transaction commits',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

        const release = Promise.withResolvers<void>();
        const started = Promise.withResolvers<void>();

        const open = store.transact(async (tx) => {
          started.resolve();

          await release.promise;

          await tx.readLatest();
        });

        await started.promise;

        // An adapter may make this wait for the transaction, so it is released after the call.
        const attach = store.attachSource('dec_mock0001', 1, transcript);

        release.resolve();

        await Promise.all([open, attach]);

        const [version] = await store.readDecision('dec_mock0001');

        expect(version?.transcript).toStrictEqual(transcript);
      },
    ],
    [
      'leaves the other versions without a source',
      async (store) => {
        await store.transact(async (tx) => {
          await tx.appendVersion(buildMockStoredVersion({ version: 1 }), 'hash-1');
          await tx.appendVersion(buildMockStoredVersion({ version: 2 }), 'hash-2');
        });

        await store.attachSource('dec_mock0001', 2, transcript);

        const versions = await store.readDecision('dec_mock0001');

        expect(versions.map((version) => version.transcript?.toolUseID ?? null)).toStrictEqual([
          null,
          'toolu_1',
        ]);
      },
    ],
    [
      'reads the versions with their sources, and the latest versions, in a snapshot',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));
        await store.attachSource('dec_mock0001', 1, transcript);

        const read = await store.readSnapshot(async (snapshot) => ({
          versions: await snapshot.readDecision('dec_mock0001'),
          latest: await snapshot.readLatest(),
        }));

        expect(read).toStrictEqual({
          versions: [{ ...buildMockStoredVersion(), transcript }],
          latest: [expect.objectContaining({ decisionID: 'dec_mock0001', version: 1 })],
        });
      },
    ],
    [
      'finds a decision by a word of its title, decision, why, rejected options or triggers',
      async (store) => {
        await store.transact(async (tx) => {
          await tx.appendVersion(
            buildMockStoredVersion({ decisionID: 'dec_a', title: 'Zebra crossing' }),
            'h-a',
          );

          await tx.appendVersion(
            buildMockStoredVersion({ decisionID: 'dec_b', decision: 'Feed the otter' }),
            'h-b',
          );

          await tx.appendVersion(
            buildMockStoredVersion({ decisionID: 'dec_c', why: 'Walruses are loud' }),
            'h-c',
          );

          await tx.appendVersion(
            buildMockStoredVersion({
              decisionID: 'dec_d',
              rejected: [{ option: 'Raise a heron', why: 'too tall' }],
            }),
            'h-d',
          );

          await tx.appendVersion(
            buildMockStoredVersion({ decisionID: 'dec_e', triggers: ['ferret licence'] }),
            'h-e',
          );
        });

        const ids = ['dec_a', 'dec_b', 'dec_c', 'dec_d', 'dec_e'];

        const found = await Promise.all(
          ['zebra', 'otter', 'walruses', 'heron', 'ferret'].map(async (word) => {
            const matches = await store.readKeywordMatches(word, ids);

            return matches.map((match) => match.decisionID);
          }),
        );

        expect(found).toStrictEqual([['dec_a'], ['dec_b'], ['dec_c'], ['dec_d'], ['dec_e']]);
      },
    ],
    [
      'matches the words of a query with or, and ranks the decision with more of them first',
      async (store) => {
        await store.transact(async (tx) => {
          await tx.appendVersion(
            buildMockStoredVersion({
              decisionID: 'dec_one',
              title: 'otter',
              decision: 'x',
              why: 'y',
            }),
            'h-1',
          );

          await tx.appendVersion(
            buildMockStoredVersion({
              decisionID: 'dec_two',
              title: 'otter heron',
              decision: 'x',
              why: 'y',
            }),
            'h-2',
          );
        });

        const matches = await store.readKeywordMatches('heron otter', ['dec_one', 'dec_two']);

        expect(matches.map((match) => match.decisionID)).toStrictEqual(['dec_two', 'dec_one']);
      },
    ],
    [
      'searches only the decisions it is given',
      async (store) => {
        await store.transact(async (tx) => {
          await tx.appendVersion(buildMockStoredVersion({ decisionID: 'dec_a' }), 'h-a');
          await tx.appendVersion(buildMockStoredVersion({ decisionID: 'dec_b' }), 'h-b');
        });

        const matches = await store.readKeywordMatches('release', ['dec_b']);

        expect(matches.map((match) => match.decisionID)).toStrictEqual(['dec_b']);
      },
    ],
    [
      'searches the latest version of a decision, not an earlier one',
      async (store) => {
        await store.transact(async (tx) => {
          await tx.appendVersion(buildMockStoredVersion({ title: 'Heron plan' }), 'h-1');

          await tx.appendVersion(
            buildMockStoredVersion({
              version: 2,
              title: 'Otter plan',
              change: { kind: 'corrected', reason: 'renamed' },
            }),
            'h-2',
          );
        });

        const [oldWord, newWord] = await Promise.all([
          store.readKeywordMatches('heron', ['dec_mock0001']),
          store.readKeywordMatches('otter', ['dec_mock0001']),
        ]);

        expect([oldWord, newWord].map((matches) => matches.length)).toStrictEqual([0, 1]);
      },
    ],
    [
      'reads a query with a double quote, a keyword of FTS5 or no letters as plain words',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'h-1'));

        const results = await Promise.all(
          ['say "release', 'NOT release', 'release AND', '"*(', ''].map(async (query) => {
            const matches = await store.readKeywordMatches(query, ['dec_mock0001']);

            return matches.length;
          }),
        );

        expect(results).toStrictEqual([1, 1, 1, 0, 0]);
      },
    ],
    [
      'reads a query word that holds a NUL as the word without it',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'h-1'));

        const matches = await store.readKeywordMatches('release\u0000', ['dec_mock0001']);

        expect(matches.map((match) => match.decisionID)).toStrictEqual(['dec_mock0001']);
      },
    ],
    [
      'reads a query word with a control character inside it as two words',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'h-1'));

        const matches = await store.readKeywordMatches('rele\u0000ase', ['dec_mock0001']);

        expect(matches).toStrictEqual([]);
      },
    ],
    [
      'gives each match a snippet',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'h-1'));

        const [match] = await store.readKeywordMatches('release', ['dec_mock0001']);

        expect(match?.snippet).toBeString();
        expect(match?.snippet).not.toBe('');
      },
    ],
    [
      'reads the text of the latest version of each decision it is asked for',
      async (store) => {
        await store.transact(async (tx) => {
          await tx.appendVersion(buildMockStoredVersion({ decisionID: 'dec_a' }), 'h-a');

          await tx.appendVersion(
            buildMockStoredVersion({
              decisionID: 'dec_a',
              version: 2,
              title: 'Newer title',
              change: { kind: 'corrected', reason: 'wording' },
            }),
            'h-a2',
          );

          await tx.appendVersion(buildMockStoredVersion({ decisionID: 'dec_b' }), 'h-b');
        });

        const texts = await store.readTexts(['dec_a']);

        expect(texts).toStrictEqual([
          {
            decisionID: 'dec_a',
            version: 2,
            text: buildDecisionText(buildMockStoredVersion({ title: 'Newer title' })),
          },
        ]);
      },
    ],
    [
      'reads back the vectors it wrote for the latest version',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'h-1'));

        const vectors = [
          Int8Array.from({ length: 256 }, (_, index) => index - 128),
          Int8Array.from({ length: 256 }, () => 5),
        ];

        await store.writeVectors('dec_mock0001', 1, vectors);

        const read = await store.readVectors();

        expect(read).toStrictEqual([{ decisionID: 'dec_mock0001', version: 1, vectors }]);
      },
    ],
    [
      'replaces the vectors of a decision when it writes them again',
      async (store) => {
        await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'h-1'));

        await store.writeVectors('dec_mock0001', 1, [
          new Int8Array(256).fill(1),
          new Int8Array(256),
        ]);

        await store.writeVectors('dec_mock0001', 1, [new Int8Array(256).fill(2)]);

        const read = await store.readVectors();

        expect(read).toStrictEqual([
          { decisionID: 'dec_mock0001', version: 1, vectors: [new Int8Array(256).fill(2)] },
        ]);
      },
    ],
    [
      'changes nothing when it writes vectors for a version that is not the latest',
      async (store) => {
        await store.transact(async (tx) => {
          await tx.appendVersion(buildMockStoredVersion(), 'h-1');

          await tx.appendVersion(
            buildMockStoredVersion({
              version: 2,
              change: { kind: 'corrected', reason: 'wording' },
            }),
            'h-2',
          );
        });

        await store.writeVectors('dec_mock0001', 2, [new Int8Array(256).fill(2)]);
        await store.writeVectors('dec_mock0001', 1, [new Int8Array(256).fill(1)]);

        const read = await store.readVectors();

        expect(read).toStrictEqual([
          { decisionID: 'dec_mock0001', version: 2, vectors: [new Int8Array(256).fill(2)] },
        ]);
      },
    ],
    [
      'changes nothing when it writes vectors for an unknown decision',
      async (store) => {
        await store.writeVectors('dec_unknown', 1, [new Int8Array(256)]);

        const read = await store.readVectors();

        expect(read).toStrictEqual([]);
      },
    ],
  ];
}
