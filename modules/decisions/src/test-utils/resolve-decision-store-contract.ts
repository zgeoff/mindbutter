import { expect } from 'bun:test';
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

        expect(third).rejects.toThrow();
      },
    ],
    [
      'refuses a first version above 1',
      async (store) => {
        const second = store.transact((tx) =>
          tx.appendVersion(buildMockStoredVersion({ version: 2 }), 'hash-2'),
        );

        await second.catch(() => null);

        expect(second).rejects.toThrow();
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

        expect(second).rejects.toThrow();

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

        expect(second).rejects.toThrow();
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

        expect(failed).rejects.toThrow('the work failed');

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
  ];
}
