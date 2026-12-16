import { expect, test } from 'bun:test';
import { parseSessionStartHook } from './parse-session-start-hook.ts';

test('it reads the session ID and folder, and ignores the other fields', () => {
  const stdin = JSON.stringify({
    session_id: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    cwd: '/home/ada/src/kite',
    source: 'compact',
    hook_event_name: 'SessionStart',
  });

  expect(parseSessionStartHook(stdin)).toStrictEqual({
    kind: 'place',
    place: { cwd: '/home/ada/src/kite', sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40' },
  });
});

test.each([
  ['text that is not JSON', 'not json'],
  ['an empty input', ''],
  ['an input with no session ID', '{"cwd":"/home/ada/src/kite"}'],
  ['an input with no folder', '{"session_id":"s1"}'],
])('it reports %s as unreadable', (_title, stdin) => {
  expect(parseSessionStartHook(stdin)).toStrictEqual({
    kind: 'unreadable',
    message: 'The hook input is not the JSON of a SessionStart hook: it needs session_id and cwd.',
  });
});
