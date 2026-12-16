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

test('it reads a Codex prompt that a user_message event carries', () => {
  const text = findOwnerText({
    type: 'event_msg',
    payload: { type: 'user_message', message: 'write the release notes' },
  });

  expect(text).toBe('write the release notes');
});

test('it reads a Codex prompt that an item_completed event carries', () => {
  const text = findOwnerText({
    type: 'event_msg',
    payload: {
      type: 'item_completed',
      item: { type: 'UserMessage', content: [{ type: 'text', text: 'write the release notes' }] },
    },
  });

  expect(text).toBe('write the release notes');
});

test('it reads no owner text from a Codex user message that carries injected instructions', () => {
  const text = findOwnerText({
    type: 'response_item',
    payload: {
      type: 'message',
      role: 'user',
      content: [{ type: 'input_text', text: '# AGENTS.md instructions for /home/ada/src/kite' }],
    },
  });

  expect(text).toBeNull();
});

test.each([
  ['an assistant message', { type: 'assistant', message: { role: 'assistant', content: [] } }],
  [
    'a Codex assistant message',
    { type: 'response_item', payload: { type: 'message', role: 'assistant', content: [] } },
  ],
  [
    'a Codex item_completed event of an agent message',
    {
      type: 'event_msg',
      payload: {
        type: 'item_completed',
        item: { type: 'AgentMessage', content: [{ type: 'text', text: 'done' }] },
      },
    },
  ],
  ['an empty message', { type: 'user', message: { role: 'user', content: '  ' } }],
  ['null', null],
])('it reads no owner text from %s', (_name, line) => {
  expect(findOwnerText(line)).toBeNull();
});
