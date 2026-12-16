import { expect, test } from 'bun:test';
import { buildMockDecisionSummary } from '../test-utils/build-mock-decision-summary.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { buildIndex } from './build-index.ts';

test('it puts the session ID in the header', () => {
  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 'sess-1' },
    buildMockWhere({ sessionID: 'sess-1' }),
    [],
  );

  expect(index.text).toContain("This session's ID is sess-1.");
});

test('it lists the narrowest rung first', () => {
  const index = buildIndex({ cwd: '/home/ada/src/kite', sessionID: 's1' }, buildMockWhere(), [
    { summary: buildMockDecisionSummary({ decisionID: 'dec_a' }), rung: 'everywhere' },
    { summary: buildMockDecisionSummary({ decisionID: 'dec_b' }), rung: 'session' },
  ]);

  expect(index.text.indexOf('dec_b')).toBeLessThan(index.text.indexOf('dec_a'));
});

test('it drops the lines that pass the character limit and counts them', () => {
  const decisions = Array.from({ length: 400 }, (_, number) => ({
    summary: buildMockDecisionSummary({ decisionID: `dec_${number}`, title: 'x'.repeat(60) }),
    rung: 'repo' as const,
  }));

  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    decisions,
  );

  expect({
    fits: index.text.length <= 10_000,
    total: index.shown + index.dropped,
    droppedSome: index.dropped > 0,
  }).toStrictEqual({ fits: true, total: 400, droppedSome: true });
});

test('it names the list command, with the flags the CLI takes, when it drops lines', () => {
  const decisions = Array.from({ length: 400 }, (_, number) => ({
    summary: buildMockDecisionSummary({ decisionID: `dec_${number}`, title: 'x'.repeat(60) }),
    rung: 'repo' as const,
  }));

  const index = buildIndex(
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
    buildMockWhere(),
    decisions,
  );

  expect(index.text).toContain(
    'mindbutter decisions list --cwd /home/ada/src/kite --session-i-d s1',
  );
});

test('it keeps the index within the limit when the folder path is long', () => {
  const decisions = Array.from({ length: 120 }, (_, number) => ({
    summary: buildMockDecisionSummary({ decisionID: `dec_${number}`, title: 'x'.repeat(100) }),
    rung: 'repo' as const,
  }));

  const index = buildIndex(
    { cwd: `/${'a'.repeat(500)}`, sessionID: 's1' },
    buildMockWhere(),
    decisions,
  );

  expect(index.text.length).toBeLessThanOrEqual(10_000);
});

test('it quotes a folder with a space in the list command', () => {
  const decisions = Array.from({ length: 400 }, (_, number) => ({
    summary: buildMockDecisionSummary({ decisionID: `dec_${number}`, title: 'x'.repeat(60) }),
    rung: 'repo' as const,
  }));

  const index = buildIndex(
    { cwd: "/tmp/Client's Work", sessionID: 's1' },
    buildMockWhere(),
    decisions,
  );

  expect(index.text).toContain(`--cwd '/tmp/Client'\\''s Work' --session-i-d s1`);
});

test('it keeps the index within the limit when a long path meets two-digit counts', () => {
  const decisions = Array.from({ length: 86 }, (_, number) => ({
    summary: buildMockDecisionSummary({
      decisionID: `dec_${String(number).padStart(4, '0')}`,
      title: 'x'.repeat(97),
    }),
    rung: 'repo' as const,
  }));

  const index = buildIndex(
    { cwd: `/${'a'.repeat(813)}`, sessionID: 's1' },
    buildMockWhere(),
    decisions,
  );

  expect({
    fits: index.text.length <= 10_000,
    shown: index.shown,
    dropped: index.dropped,
  }).toStrictEqual({ fits: true, shown: 75, dropped: 11 });
});
