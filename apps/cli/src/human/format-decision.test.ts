import { expect, test } from 'bun:test';
import { formatDecision } from './format-decision.ts';

test('it writes the latest version and the history', () => {
  const text = formatDecision({
    decisionID: 'dec_a',
    state: 'current',
    versions: [
      {
        version: 1,
        title: 'Release notes',
        decision: 'List each change.',
        why: 'Users read them.',
        rejected: [{ option: 'commit subjects', why: 'they are for maintainers' }],
        holds: 'repo',
        change: { kind: 'recorded' },
        writer: { writtenAt: '2026-12-01T09:00:00.000Z' },
      },
    ],
  });

  expect(text).toBe(
    [
      'dec_a (current) Release notes',
      'Holds: repo',
      'Decision: List each change.',
      'Why: Users read them.',
      '  Rejected: commit subjects, because they are for maintainers',
      'History:',
      '  v1 recorded at 2026-12-01T09:00:00.000Z',
    ].join('\n'),
  );
});
