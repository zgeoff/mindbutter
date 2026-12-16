import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '@mindbutter/decisions/test-utils/build-mock-latest-version';
import { buildTriggerLookup } from './build-trigger-lookup.ts';

test('it files a current decision under the first word of each of its phrases', () => {
  const lookup = buildTriggerLookup(
    [buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['blue door', 'red'] })],
    new Map([
      ['blue door', ['blue', 'door']],
      ['red', ['red']],
    ]),
  );

  expect([...lookup.byFirstWord]).toStrictEqual([
    ['blue', [{ phrase: 'blue door', words: ['blue', 'door'], decisionIDs: ['dec_1'] }]],
    ['red', [{ phrase: 'red', words: ['red'], decisionIDs: ['dec_1'] }]],
  ]);
});

test('it counts the words of each phrase as the matcher compares them', () => {
  const lookup = buildTriggerLookup(
    [buildMockLatestVersion({ decisionID: 'dec_1', triggers: ['résume review', '---'] })],
    new Map([
      ['résume review', ['resum', 'review']],
      ['---', []],
    ]),
  );

  expect(lookup.candidates.get('dec_1')?.wordCounts).toStrictEqual(
    new Map([
      ['résume review', 2],
      ['---', 0],
    ]),
  );
});

test('it leaves out a decision with no phrase, a retracted one and a replaced one', () => {
  const lookup = buildTriggerLookup(
    [
      buildMockLatestVersion({ decisionID: 'dec_1', triggers: [] }),
      buildMockLatestVersion({
        decisionID: 'dec_2',
        triggers: ['a'],
        change: { kind: 'retracted', reason: 'no' },
      }),
      buildMockLatestVersion({ decisionID: 'dec_3', triggers: ['a'] }),
      buildMockLatestVersion({ decisionID: 'dec_4', triggers: ['a'], replaces: ['dec_3'] }),
    ],
    new Map([['a', ['a']]]),
  );

  expect([...lookup.candidates.keys()]).toStrictEqual(['dec_4']);
});
