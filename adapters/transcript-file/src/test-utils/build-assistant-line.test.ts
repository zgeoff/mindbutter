import { expect, test } from 'bun:test';
import { buildAssistantLine } from './build-assistant-line.ts';

test('it builds one JSON line that ends with a line break', () => {
  const line = buildAssistantLine('I add a changelog entry.');

  expect([line.endsWith('\n'), JSON.parse(line)]).toStrictEqual([
    true,
    {
      type: 'assistant',
      message: { role: 'assistant', content: [{ type: 'text', text: 'I add a changelog entry.' }] },
    },
  ]);
});
