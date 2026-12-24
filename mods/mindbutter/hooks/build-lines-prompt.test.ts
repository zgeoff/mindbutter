import { expect, test } from 'bun:test';
import { buildLinesPrompt } from './build-lines-prompt.ts';

test('it puts each reply in an item with the end of the agent message', () => {
  const prompt = buildLinesPrompt([
    { id: 'u1', agentText: 'Shall I?', reply: 'yep' },
    { id: 'u2', agentText: '', reply: 'no' },
  ]);

  expect(prompt).toContain(
    'answer null.\n\n<item id="u1">\n<agent>…Shall I?</agent>\n<reply>yep</reply>\n</item>\n<item id="u2">\n<agent>…</agent>\n<reply>no</reply>\n</item>\n\nAnswer with only JSON: {"<id>":"line" or null}, one entry for each item.',
  );
});
