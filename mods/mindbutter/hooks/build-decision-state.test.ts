import { expect, test } from 'bun:test';
import { buildDecisionState } from './build-decision-state.ts';

test('it cuts the agent text to its last 500 characters and a long message to its two ends', () => {
  const state = buildDecisionState(
    `lost ${'a'.repeat(491)} \n\n  the  end.`,
    `${'b'.repeat(750)}middle${'c'.repeat(750)}`,
    null,
  );

  expect(state).toStrictEqual({
    agent_message_before: `${'a'.repeat(491)} the end.`,
    user_message: `${'b'.repeat(750)} […] ${'c'.repeat(750)}`,
    what_the_reply_settled: '',
  });
});

test('it sends a message of 1500 characters whole, with the line it settled', () => {
  const state = buildDecisionState('', 'b'.repeat(1500), 'Agreed to mulch.');

  expect(state).toStrictEqual({
    agent_message_before: '',
    user_message: 'b'.repeat(1500),
    what_the_reply_settled: 'Agreed to mulch.',
  });
});
