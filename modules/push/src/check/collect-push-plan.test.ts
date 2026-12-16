import { expect, test } from 'bun:test';
import { buildMockTriggerMatch } from '../test-utils/build-mock-trigger-match.ts';
import { collectPushPlan } from './collect-push-plan.ts';

test('it prepares a matched decision with its longest phrase', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({
        phrases: ['notes', 'release notes', 'a b'],
        wordCounts: new Map([
          ['notes', 1],
          ['release notes', 2],
          ['a b', 2],
        ]),
      }),
    ],
    { delivered: [], prepared: [] },
  );

  expect(plan.map((entry) => [entry.match.decisionID, entry.phrase, entry.outcome])).toStrictEqual([
    ['dec_mock0001', 'release notes', 'prepared'],
  ]);
});

test('it takes the first phrase the decision lists when two have as many words', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({
        phrases: ['beta', 'alpha'],
        wordCounts: new Map([
          ['beta', 1],
          ['alpha', 1],
        ]),
      }),
    ],
    {
      delivered: [],
      prepared: [],
    },
  );

  expect(plan[0]?.phrase).toBe('beta');
});

test('it prepares at most 3, those with the most words first and then the newest', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({
        decisionID: 'dec_a',
        phrases: ['one'],
        wordCounts: new Map([['one', 1]]),
        recordedAt: '2026-12-01T00:00:00Z',
      }),
      buildMockTriggerMatch({
        decisionID: 'dec_b',
        phrases: ['one'],
        wordCounts: new Map([['one', 1]]),
        recordedAt: '2026-12-03T00:00:00Z',
      }),
      buildMockTriggerMatch({
        decisionID: 'dec_c',
        phrases: ['one two'],
        wordCounts: new Map([['one two', 2]]),
        recordedAt: '2026-12-01T00:00:00Z',
      }),
      buildMockTriggerMatch({
        decisionID: 'dec_d',
        phrases: ['one'],
        wordCounts: new Map([['one', 1]]),
        recordedAt: '2026-12-02T00:00:00Z',
      }),
    ],
    { delivered: [], prepared: [] },
  );

  expect(plan.map((entry) => [entry.match.decisionID, entry.phrase, entry.outcome])).toStrictEqual([
    ['dec_c', 'one two', 'prepared'],
    ['dec_b', 'one', 'prepared'],
    ['dec_d', 'one', 'prepared'],
    ['dec_a', 'one', 'over-cap'],
  ]);
});

test('it breaks a tie of words and time by decision ID', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({
        decisionID: 'dec_b',
        phrases: ['one'],
        wordCounts: new Map([['one', 1]]),
      }),
      buildMockTriggerMatch({
        decisionID: 'dec_a',
        phrases: ['one'],
        wordCounts: new Map([['one', 1]]),
      }),
    ],
    { delivered: [], prepared: [] },
  );

  expect(plan.map((entry) => entry.match.decisionID)).toStrictEqual(['dec_a', 'dec_b']);
});

test('it skips a decision whose current version was delivered, and logs it already pushed', () => {
  const plan = collectPushPlan([buildMockTriggerMatch({ version: 2 })], {
    delivered: [{ decisionID: 'dec_mock0001', version: 2 }],
    prepared: [],
  });

  expect(plan.map((entry) => [entry.match.decisionID, entry.phrase, entry.outcome])).toStrictEqual([
    ['dec_mock0001', 'release notes', 'already-pushed'],
  ]);
});

test('it pushes a decision again when only an older version was delivered', () => {
  const plan = collectPushPlan([buildMockTriggerMatch({ version: 2 })], {
    delivered: [{ decisionID: 'dec_mock0001', version: 1 }],
    prepared: [],
  });

  expect(plan[0]?.outcome).toBe('prepared');
});

test('it leaves an already-pushed decision out of the cap', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({ decisionID: 'dec_a' }),
      buildMockTriggerMatch({ decisionID: 'dec_b' }),
      buildMockTriggerMatch({ decisionID: 'dec_c' }),
      buildMockTriggerMatch({ decisionID: 'dec_d' }),
    ],
    { delivered: [{ decisionID: 'dec_a', version: 1 }], prepared: [] },
  );

  expect(plan.map((entry) => entry.outcome)).toStrictEqual([
    'prepared',
    'prepared',
    'prepared',
    'already-pushed',
  ]);
});

test('it pushes again a prepared match that matched nothing this time, with its old phrase', () => {
  const plan = collectPushPlan(
    [buildMockTriggerMatch({ wordCounts: new Map([['changelog entry', 2]]), phrases: [] })],
    {
      delivered: [],
      prepared: [{ decisionID: 'dec_mock0001', version: 1, phrase: 'changelog entry', atMs: 0 }],
    },
  );

  expect(plan.map((entry) => [entry.match.decisionID, entry.phrase, entry.outcome])).toStrictEqual([
    ['dec_mock0001', 'changelog entry', 'prepared'],
  ]);
});

test('it drops a decision with no phrase from this check or the history', () => {
  const plan = collectPushPlan([buildMockTriggerMatch({ phrases: [] })], {
    delivered: [],
    prepared: [],
  });

  expect(plan).toStrictEqual([]);
});

test('it drops a prepared match whose corrected version no longer lists its phrase', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({
        version: 2,
        wordCounts: new Map([['release notes', 2]]),
        phrases: [],
      }),
    ],
    {
      delivered: [],
      prepared: [{ decisionID: 'dec_mock0001', version: 1, phrase: 'changelog entry', atMs: 0 }],
    },
  );

  expect(plan).toStrictEqual([]);
});

test('it counts the words of a phrase as the matcher does, so "red-blue-green" has three', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({
        decisionID: 'dec_a',
        phrases: ['red-blue-green'],
        wordCounts: new Map([['red-blue-green', 3]]),
      }),
      buildMockTriggerMatch({
        decisionID: 'dec_b',
        phrases: ['one two'],
        wordCounts: new Map([['one two', 2]]),
      }),
      buildMockTriggerMatch({
        decisionID: 'dec_c',
        phrases: ['one two'],
        wordCounts: new Map([['one two', 2]]),
      }),
      buildMockTriggerMatch({
        decisionID: 'dec_d',
        phrases: ['one two'],
        wordCounts: new Map([['one two', 2]]),
      }),
    ],
    { delivered: [], prepared: [] },
  );

  expect(plan.map((entry) => [entry.match.decisionID, entry.outcome])).toStrictEqual([
    ['dec_a', 'prepared'],
    ['dec_b', 'prepared'],
    ['dec_c', 'prepared'],
    ['dec_d', 'over-cap'],
  ]);
});

test('it ranks a phrase by the words the matcher counted, so a decomposed accent is no extra word', () => {
  const plan = collectPushPlan(
    [
      buildMockTriggerMatch({
        decisionID: 'dec_old',
        phrases: ['résume review'],
        wordCounts: new Map([['résume review', 2]]),
        recordedAt: '2026-12-01T00:00:00Z',
      }),
      ...['dec_b', 'dec_c', 'dec_d'].map((decisionID) =>
        buildMockTriggerMatch({
          decisionID,
          phrases: ['blue door'],
          wordCounts: new Map([['blue door', 2]]),
          recordedAt: '2026-12-05T00:00:00Z',
        }),
      ),
    ],
    { delivered: [], prepared: [] },
  );

  expect(plan.map((entry) => [entry.match.decisionID, entry.outcome])).toStrictEqual([
    ['dec_b', 'prepared'],
    ['dec_c', 'prepared'],
    ['dec_d', 'prepared'],
    ['dec_old', 'over-cap'],
  ]);
});
