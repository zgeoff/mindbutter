import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '@mindbutter/decisions/test-utils/build-mock-latest-version';
import { buildMockWhere } from '@mindbutter/decisions/test-utils/build-mock-where';
import { buildLowercaseTokenizer } from '../test-utils/build-lowercase-tokenizer.ts';
import { buildTriggerIndex } from './build-trigger-index.ts';

function setupTest() {
  const lowercase = buildLowercaseTokenizer();
  const tokenized: string[][] = [];

  const index = buildTriggerIndex((texts) => {
    tokenized.push([...texts]);

    return lowercase(texts);
  });

  return { index, tokenized };
}

test('it tokenizes each phrase once across updates, and each check text once', async () => {
  const ctx = setupTest();

  await ctx.index.update([
    buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['blue door'] }),
  ]);

  await ctx.index.update([
    buildMockLatestVersion({ decisionID: 'dec_2', triggers: ['blue door', 'red roof'] }),
  ]);

  await ctx.index.match(['paint the blue door', 'and the red roof'], buildMockWhere(), []);

  expect(ctx.tokenized).toStrictEqual([
    ['blue door'],
    ['red roof'],
    ['paint the blue door', 'and the red roof'],
  ]);
});

test('it matches against the newest version an update gave', async () => {
  const ctx = setupTest();

  await ctx.index.update([
    buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['blue door'] }),
  ]);

  await ctx.index.update([
    buildMockLatestVersion({ decisionID: 'dec_1', version: 2, triggers: ['red roof'] }),
  ]);

  const matches = await ctx.index.match(['the blue door', 'the red roof'], buildMockWhere(), []);

  expect(matches.map((match) => [match.version, match.phrases])).toStrictEqual([[2, ['red roof']]]);
});

test('it says whether a version is still current', async () => {
  const ctx = setupTest();

  await ctx.index.update([
    buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['blue door'] }),
  ]);

  await ctx.index.update([
    buildMockLatestVersion({
      decisionID: 'dec_1',
      version: 2,
      triggers: ['blue door'],
      change: { kind: 'retracted', reason: 'no' },
    }),
  ]);

  expect([ctx.index.isCurrent('dec_1', 1), ctx.index.isCurrent('dec_1', 2)]).toStrictEqual([
    false,
    false,
  ]);
});
