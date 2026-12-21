import { expect, test } from 'bun:test';
import { buildMockDecisionSummary } from '../test-utils/build-mock-decision-summary.ts';
import { buildMockIndexedDecisions } from '../test-utils/build-mock-indexed-decisions.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { buildIndex } from './build-index.ts';

test('it puts the session ID in the header', () => {
  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere({ sessionID: 's1' }),
    [],
    10_000,
  );

  expect(index.text).toContain("This session's ID is s1.");
});

test('it lists each rung under its heading, widest first, and marks an empty rung', () => {
  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    [
      {
        summary: buildMockDecisionSummary({ decisionID: 'dec_s', title: 'Session one' }),
        rung: 'session',
      },
      {
        summary: buildMockDecisionSummary({ decisionID: 'dec_e', title: 'Everywhere one' }),
        rung: 'everywhere',
      },
      {
        summary: buildMockDecisionSummary({ decisionID: 'dec_r', title: 'Repo one' }),
        rung: 'repo',
      },
    ],
    10_000,
  );

  expect(index.text.split('\n').slice(3)).toStrictEqual([
    'Everywhere',
    '- dec_e Everywhere one',
    'This repo (github.com/acme/kite)',
    '- dec_r Repo one',
    'This branch (retry-queue)',
    '(none)',
    'This session',
    '- dec_s Session one',
  ]);
});

test('it lists a rung newest first, with a tie broken by decision ID', () => {
  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    [
      {
        summary: buildMockDecisionSummary({
          decisionID: 'dec_b',
          recordedAt: '2026-01-02T00:00:00.000Z',
          title: 'b',
        }),
        rung: 'repo',
      },
      {
        summary: buildMockDecisionSummary({
          decisionID: 'dec_a',
          recordedAt: '2026-01-01T00:00:00.000Z',
          title: 'a',
        }),
        rung: 'repo',
      },
      {
        summary: buildMockDecisionSummary({
          decisionID: 'dec_d',
          recordedAt: '2026-01-02T00:00:00.000Z',
          title: 'd',
        }),
        rung: 'repo',
      },
    ],
    10_000,
  );

  expect(index.text.split('\n').filter((line) => line.startsWith('- '))).toStrictEqual([
    '- dec_b b',
    '- dec_d d',
    '- dec_a a',
  ]);
});

test('it leaves out the repo and branch rungs outside a git repo', () => {
  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere({ repo: null, branch: null }),
    [],
    10_000,
  );

  expect(index.text.split('\n').slice(3)).toStrictEqual([
    'Everywhere',
    '(none)',
    'This session',
    '(none)',
  ]);
});

test('it leaves out the branch rung on a detached HEAD', () => {
  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere({ branch: null }),
    [],
    10_000,
  );

  expect(index.text.split('\n').slice(3)).toStrictEqual([
    'Everywhere',
    '(none)',
    'This repo (github.com/acme/kite)',
    '(none)',
    'This session',
    '(none)',
  ]);
});

test('it drops the oldest line of the rung with the most lines, and counts what it dropped', () => {
  const entries = [
    ...buildMockIndexedDecisions('everywhere', 2),
    ...buildMockIndexedDecisions('repo', 12),
  ];

  const full = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    entries,
    10_000,
  );

  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    entries,
    full.text.length - 100,
  );

  const lines = index.text.split('\n');

  expect({
    everywhereKept: lines.filter((line) => line.startsWith('- dec_everywhere')).length,
    repoKept: lines.filter((line) => line.startsWith('- dec_repo')).length,
    newestRepoKept: lines.includes(`- dec_repo0011 ${'x'.repeat(60)}`),
    oldestRepoKept: lines.includes(`- dec_repo0000 ${'x'.repeat(60)}`),
    countLine: lines.find((line) => line.startsWith('- ') && line.includes(' more: ')),
    dropped: index.dropped,
    shown: index.shown,
  }).toStrictEqual({
    everywhereKept: 2,
    repoKept: 9,
    newestRepoKept: true,
    oldestRepoKept: false,
    countLine:
      '- 3 more: mindbutter decisions list --holds repo --cwd /home/ada/src/kite --session-i-d s1',
    dropped: 3,
    shown: 11,
  });
});

test('it drops from the earlier rung when two rungs have the same number of lines', () => {
  const entries = [
    ...buildMockIndexedDecisions('everywhere', 3),
    ...buildMockIndexedDecisions('repo', 3),
  ];

  const full = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    entries,
    10_000,
  );

  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    entries,
    full.text.length - 1,
  );

  expect(index.text.split('\n').filter((line) => line.includes(' more: '))).toStrictEqual([
    '- 2 more: mindbutter decisions list --holds everywhere --cwd /home/ada/src/kite --session-i-d s1',
    '- 1 more: mindbutter decisions list --holds repo --cwd /home/ada/src/kite --session-i-d s1',
  ]);
});

test('it prints only the count line for a rung that lost every line', () => {
  const entries = [
    ...buildMockIndexedDecisions('repo', 3, 100),
    ...buildMockIndexedDecisions('session', 40, 100),
  ];

  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    entries,
    600,
  );

  const lines = index.text.split('\n');
  const repoAt = lines.indexOf('This repo (github.com/acme/kite)');

  expect({
    repoSection: lines.slice(repoAt, repoAt + 3),
    fits: index.text.length <= 600,
    total: index.shown + index.dropped,
  }).toStrictEqual({
    repoSection: [
      'This repo (github.com/acme/kite)',
      '- 3 more: mindbutter decisions list --holds repo --cwd /home/ada/src/kite --session-i-d s1',
      'This branch (retry-queue)',
    ],
    fits: true,
    total: 43,
  });
});

test('it fits the limit at every limit, whatever the digits of the counts', () => {
  const entries = [
    ...buildMockIndexedDecisions('everywhere', 14),
    ...buildMockIndexedDecisions('repo', 23),
  ];

  const limits = Array.from({ length: 200 }, (_, number) => 900 + number * 7);

  const results = limits.map((limit) =>
    buildIndex({ cwd: '/home/ada/src/kite', sessionID: 's1' }, buildMockWhere(), entries, limit),
  );

  expect(results.map((result, index) => result.text.length <= (limits[index] ?? 0))).toSatisfyAll(
    (fits: boolean) => fits,
  );
});

test('it quotes a folder with a space in the list command', () => {
  const index = buildIndex(
    { cwd: "/tmp/Client's Work", sessionID: 's1' },
    buildMockWhere(),
    buildMockIndexedDecisions('repo', 400),
    10_000,
  );

  expect(index.text).toContain(`--cwd '/tmp/Client'\\''s Work' --session-i-d s1`);
});

test('it keeps the 10,000-character limit with a long folder path', () => {
  const index = buildIndex(
    { cwd: `/${'a'.repeat(500)}`, sessionID: 's1' },
    buildMockWhere(),
    [
      ...buildMockIndexedDecisions('everywhere', 60, 100),
      ...buildMockIndexedDecisions('repo', 60, 100),
    ],
    10_000,
  );

  expect(index.text.length).toBeLessThanOrEqual(10_000);
});

test('it builds the index of 10,000 decisions within 500 ms', () => {
  const entries = buildMockIndexedDecisions('repo', 10_000);
  const startedAtMs = performance.now();

  buildIndex({ cwd: '/home/ada/src/kite', sessionID: 's1' }, buildMockWhere(), entries, 10_000);

  expect(performance.now() - startedAtMs).toBeLessThan(500);
});

test('it keeps the limit when the folder path is too long for a count line on every rung', () => {
  const cwd = `/${Array.from({ length: 14 }, () => 'a'.repeat(200)).join('/')}`;

  const entries = (['everywhere', 'repo', 'branch', 'session'] as const).flatMap((rung) =>
    buildMockIndexedDecisions(rung, 100),
  );

  const index = buildIndex({ cwd, sessionID: 's1' }, buildMockWhere(), entries, 10_000);
  const lines = index.text.split('\n');

  expect({
    fits: index.text.length <= 10_000,
    shown: index.shown,
    dropped: index.dropped,
    last: lines.at(-1),
  }).toStrictEqual({
    fits: true,
    shown: 0,
    dropped: 400,
    last: `--cwd ${cwd} --session-i-d s1`,
  });
});

test('it tells the agent how to list dropped decisions when even the shared flags are too long', () => {
  const cwd = `/${Array.from({ length: 14 }, () => "'".repeat(200)).join('/')}`;
  const entries = buildMockIndexedDecisions('session', 100, 100);
  const index = buildIndex({ cwd, sessionID: 's1' }, buildMockWhere(), entries, 10_000);

  expect(index).toStrictEqual({
    text: [
      "mindbutter: the owner's decisions that hold here. This session's ID is s1.",
      'Before you ask the owner something or decide for them, check this list and search mindbutter.',
      'Record a decision only when it meets the bar in mindbutter_decisions_record.',
      '- 100 more: mindbutter decisions list --holds session (add the flags on the last line)',
      'Run from the folder where this session started. Add --session-i-d with your session ID.',
    ].join('\n'),
    shown: 0,
    dropped: 100,
  });
});
