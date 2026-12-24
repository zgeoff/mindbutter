import { expect, test } from 'bun:test';
import { buildDecisionBody } from './build-decision-body.ts';

test('it asks one question about the message, of a provider that keeps nothing', () => {
  const state = {
    agent_message_before: 'Beans or peas?',
    user_message: 'peas',
    what_the_reply_settled: 'Chose peas.',
  };

  expect(JSON.parse(buildDecisionBody(state))).toStrictEqual({
    model: 'typesafe/jev-1.16',
    provider: { zdr: true, data_collection: 'deny' },
    state,
    questions: {
      later: {
        type: 'noul',
        instructions: expect.stringMatching(/^Could this message still matter later/u),
      },
    },
  });
});
