import { expect, test } from 'bun:test';
import { buildPushCheckOutput } from './build-push-check-output.ts';

test('it keeps every field of the check and copies its matches into a list', () => {
  const matches = [
    { decisionID: 'dec_1', version: 1, phrase: 'release notes', excerpt: null, outcome: 'pushed' },
  ] as const;

  const output = buildPushCheckOutput({
    checkID: 'chk_1',
    at: '2026-12-01T09:30:00.000Z',
    sessionID: 's1',
    cwd: '/home/ada/src/kite',
    moment: 'tool',
    source: { transcriptPath: '/t.jsonl', from: 0, to: 9 },
    matches,
  });

  expect(output).toStrictEqual({
    checkID: 'chk_1',
    at: '2026-12-01T09:30:00.000Z',
    sessionID: 's1',
    cwd: '/home/ada/src/kite',
    moment: 'tool',
    source: { transcriptPath: '/t.jsonl', from: 0, to: 9 },
    matches: [...matches],
  });
});
