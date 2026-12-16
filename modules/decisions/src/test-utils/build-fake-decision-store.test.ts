import { expect, test } from 'bun:test';
import { buildFakeDecisionStore } from './build-fake-decision-store.ts';
import { buildMockStoredVersion } from './build-mock-stored-version.ts';
import { resolveDecisionStoreContract } from './resolve-decision-store-contract.ts';

test.each(resolveDecisionStoreContract())('#buildFakeDecisionStore %s', async (_title, check) => {
  await check(buildFakeDecisionStore());
});

test('it reads none of a write that commits while a snapshot is open', async () => {
  const store = buildFakeDecisionStore();

  await store.transact((tx) => tx.appendVersion(buildMockStoredVersion(), 'hash-1'));

  const read = await store.readSnapshot(async (snapshot) => {
    const versions = await snapshot.readDecision('dec_mock0001');

    await store.transact((tx) =>
      tx.appendVersion(buildMockStoredVersion({ version: 2 }), 'hash-2'),
    );

    const latest = await snapshot.readLatest();

    return { versions: versions.length, latest: latest.map((version) => version.version) };
  });

  expect(read).toStrictEqual({ versions: 1, latest: [1] });
});
