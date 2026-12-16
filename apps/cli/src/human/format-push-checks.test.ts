import { expect, test } from 'bun:test';
import { formatPushChecks } from './format-push-checks.ts';

test('it writes a line for a check and a line for each of its matches', () => {
  const text = formatPushChecks([
    {
      checkID: 'chk_1',
      at: '2026-12-01T09:30:00.000Z',
      moment: 'tool',
      sessionID: 's1',
      matches: [
        {
          decisionID: 'dec_7Hq2',
          version: 2,
          phrase: 'changelog entry',
          excerpt: 'I add a changelog entry.',
          outcome: 'pushed',
        },
        { decisionID: 'dec_3Pm8', version: 1, phrase: 'retry', excerpt: null, outcome: 'over-cap' },
      ],
    },
  ]);

  expect(text).toBe(
    [
      '2026-12-01T09:30:00.000Z tool session s1',
      '  dec_7Hq2 v2 "changelog entry" pushed: I add a changelog entry.',
      '  dec_3Pm8 v1 "retry" over-cap',
    ].join('\n'),
  );
});

test('it says when a check matched nothing', () => {
  const text = formatPushChecks([
    {
      checkID: 'chk_1',
      at: '2026-12-01T09:30:00.000Z',
      moment: 'prompt',
      sessionID: 's2',
      matches: [],
    },
  ]);

  expect(text).toBe('2026-12-01T09:30:00.000Z prompt session s2: nothing matched');
});

test('it says when there are no checks', () => {
  expect(formatPushChecks([])).toBe('No checks.');
});
