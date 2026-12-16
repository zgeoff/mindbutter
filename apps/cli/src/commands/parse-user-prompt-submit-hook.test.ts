import { expect, test } from 'bun:test';
import { parseUserPromptSubmitHook } from './parse-user-prompt-submit-hook.ts';

test('it reads the session, folder, transcript and message, and ignores the other fields', () => {
  const stdin = JSON.stringify({
    session_id: 's1',
    cwd: '/home/ada/src/kite',
    transcript_path: '/home/ada/.claude/projects/kite/s1.jsonl',
    permission_mode: 'default',
    hook_event_name: 'UserPromptSubmit',
    prompt: 'write a changelog entry',
  });

  expect(parseUserPromptSubmitHook(stdin)).toStrictEqual({
    kind: 'check',
    check: {
      sessionID: 's1',
      cwd: '/home/ada/src/kite',
      transcriptPath: '/home/ada/.claude/projects/kite/s1.jsonl',
      moment: 'prompt',
      prompt: 'write a changelog entry',
    },
  });
});

test('it keeps an empty message', () => {
  const stdin = JSON.stringify({ session_id: 's1', cwd: '/c', transcript_path: '/t', prompt: '' });

  expect(parseUserPromptSubmitHook(stdin)).toMatchObject({ check: { prompt: '' } });
});

test.each([
  ['text that is not JSON', 'not json'],
  ['an empty input', ''],
  ['an input with no prompt', '{"session_id":"s1","cwd":"/c","transcript_path":"/t"}'],
])('it reports %s as unreadable', (_name, stdin) => {
  expect(parseUserPromptSubmitHook(stdin)).toMatchObject({ kind: 'unreadable' });
});

test.each([
  ['a null transcript path', '{"session_id":"s1","cwd":"/c","transcript_path":null,"prompt":"p"}'],
  ['no transcript path', '{"session_id":"s1","cwd":"/c","prompt":"p"}'],
  ['an empty transcript path', '{"session_id":"s1","cwd":"/c","transcript_path":"","prompt":"p"}'],
])('it checks the message alone for an input with %s', (_name, stdin) => {
  expect(parseUserPromptSubmitHook(stdin)).toStrictEqual({
    kind: 'check',
    check: { sessionID: 's1', cwd: '/c', transcriptPath: null, moment: 'prompt', prompt: 'p' },
  });
});
