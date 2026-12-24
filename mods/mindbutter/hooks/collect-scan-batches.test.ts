import { expect, test } from 'bun:test';
import { collectScanBatches } from './collect-scan-batches.ts';
import { MAX_SCAN_BYTES } from './constants.ts';

test('it joins the texts sent and their sources, and says which lines are whose', () => {
  const batches = collectScanBatches([
    {
      id: 'u1',
      state: {
        agent_message_before: 'Peas?',
        user_message: 'yes\nplease',
        what_the_reply_settled: '',
      },
      sources: ['Beans? Peas?', 'yes\nplease'],
    },
    {
      id: 'u2',
      state: { agent_message_before: '', user_message: 'mulch', what_the_reply_settled: 'Agreed.' },
      sources: [],
    },
  ]);

  expect(batches).toStrictEqual([
    {
      text: 'Peas?\nyes\nplease\n\nBeans? Peas?\nyes\nplease\n\n\n\nmulch\nAgreed.',
      messages: [
        { id: 'u1', firstLine: 1, lastLine: 7 },
        { id: 'u2', firstLine: 10, lastLine: 12 },
      ],
    },
  ]);
});

test('it starts another batch when the bytes would pass the limit', () => {
  const state = {
    agent_message_before: '',
    user_message: 'é'.repeat(MAX_SCAN_BYTES / 4),
    what_the_reply_settled: '',
  };

  const batches = collectScanBatches(['u1', 'u2', 'u3'].map((id) => ({ id, state, sources: [] })));

  expect(batches.map((batch) => batch.messages)).toStrictEqual([
    [{ id: 'u1', firstLine: 1, lastLine: 3 }],
    [{ id: 'u2', firstLine: 1, lastLine: 3 }],
    [{ id: 'u3', firstLine: 1, lastLine: 3 }],
  ]);
});

test('it makes no batch of nothing', () => {
  expect(collectScanBatches([])).toStrictEqual([]);
});
