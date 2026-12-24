import { expect, test } from 'bun:test';
import { buildChangesPrompt } from './build-changes-prompt.ts';

test('it numbers the messages from 1, indents their lines by three and adds the lines settled', () => {
  const prompt = buildChangesPrompt(
    [
      { id: 'u1', text: 'plant beans\n\nand peas', agentRowsBefore: 0 },
      { id: 'u2', text: 'yes', agentRowsBefore: 0 },
    ],
    { u2: 'Agreed to sow in April.' },
  );

  expect(prompt).toContain(
    '<messages>\n#1 plant beans\n   and peas\n#2 yes [Agreed to sow in April.]\n</messages>',
  );
});
