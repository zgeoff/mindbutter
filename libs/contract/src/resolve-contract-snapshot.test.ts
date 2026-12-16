import { expect, test } from 'bun:test';
import committed from '../openapi.json' with { type: 'json' };
import { resolveContractSnapshot } from './resolve-contract-snapshot.ts';

test('it matches the committed snapshot, which `bun run render` writes', async () => {
  const built = await resolveContractSnapshot();

  expect(JSON.parse(built), 'run `bun run render` in libs/contract').toStrictEqual(committed);
});
