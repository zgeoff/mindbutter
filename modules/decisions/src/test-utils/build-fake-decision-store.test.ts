import { test } from 'bun:test';
import { buildFakeDecisionStore } from './build-fake-decision-store.ts';
import { resolveDecisionStoreContract } from './resolve-decision-store-contract.ts';

test.each(resolveDecisionStoreContract())('#buildFakeDecisionStore %s', async (_title, check) => {
  await check(buildFakeDecisionStore());
});
