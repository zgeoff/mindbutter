import { expect, test } from 'bun:test';
import { collectUnanswered } from './collect-unanswered.ts';

test('it batches the short replies with no saved answer by 15', () => {
  const messages = Array.from({ length: 17 }, (_, index) => ({
    id: `u${index}`,
    text: 'yes',
    agentRowsBefore: 0,
  }));

  const batches = collectUnanswered(messages, { u0: null });

  expect(batches.map((batch) => batch.map((message) => message.id))).toStrictEqual([
    messages.slice(1, 16).map((message) => message.id),
    ['u16'],
  ]);
});

test.each([
  [80, 1],
  [81, 0],
])('it takes a message of %i characters as %i batches', (length, batches) => {
  const messages = [{ id: 'u1', text: 'a'.repeat(length), agentRowsBefore: 0 }];

  expect(collectUnanswered(messages, {})).toHaveLength(batches);
});
