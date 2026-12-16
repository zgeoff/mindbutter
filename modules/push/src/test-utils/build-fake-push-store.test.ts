import { expect, test } from 'bun:test';
import { buildFakeDecisionStore } from '@mindbutter/decisions/test-utils/build-fake-decision-store';
import { buildFakePushStore } from './build-fake-push-store.ts';
import { resolvePushStoreContract } from './resolve-push-store-contract.ts';

test.each(resolvePushStoreContract())('#buildFakePushStore %s', async (_title, check) => {
  const decisionStore = buildFakeDecisionStore();

  await check({ decisionStore, pushStore: buildFakePushStore(decisionStore) });
});

test('it does not stem: a phrase matches only the words it names', async () => {
  const decisionStore = buildFakeDecisionStore();
  const pushStore = buildFakePushStore(decisionStore);

  const matches = await pushStore.matchTriggers(
    ['changelog entries'],
    { repo: null, branch: null, sessionID: 's' },
    [],
  );

  expect(matches).toStrictEqual([]);
});
