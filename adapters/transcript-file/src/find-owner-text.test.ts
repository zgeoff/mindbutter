import { expect, test } from 'bun:test';
import { findOwnerText } from './find-owner-text.ts';

test('it reads a Claude Code message whose content is text', () => {
  const text = findOwnerText({
    type: 'user',
    message: { role: 'user', content: 'add a changelog entry' },
  });

  expect(text).toBe('add a changelog entry');
});

test('it reads the text blocks of a Claude Code message', () => {
  const text = findOwnerText({
    type: 'user',
    message: {
      role: 'user',
      content: [
        { type: 'text', text: 'first' },
        { type: 'text', text: 'second' },
      ],
    },
  });

  expect(text).toBe('first\nsecond');
});

test('it reads no tool result as the owner speaking', () => {
  const text = findOwnerText({
    type: 'user',
    message: {
      role: 'user',
      content: [
        { type: 'tool_result', content: 'ok' },
        { type: 'text', text: 'x' },
      ],
    },
  });

  expect(text).toBeNull();
});

test('it reads no message that the tool marks as its own', () => {
  const text = findOwnerText({
    type: 'user',
    isMeta: true,
    message: { role: 'user', content: 'Caveat: local commands' },
  });

  expect(text).toBeNull();
});

test('it reads a Codex user message', () => {
  const text = findOwnerText({
    type: 'response_item',
    payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'write it' }] },
  });

  expect(text).toBe('write it');
});

test.each([
  ['an assistant message', { type: 'assistant', message: { role: 'assistant', content: [] } }],
  [
    'a Codex assistant message',
    { type: 'response_item', payload: { type: 'message', role: 'assistant', content: [] } },
  ],
  ['an empty message', { type: 'user', message: { role: 'user', content: '  ' } }],
  ['null', null],
])('it reads no owner text from %s', (_name, line) => {
  expect(findOwnerText(line)).toBeNull();
});
