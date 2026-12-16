import { expect, test } from 'bun:test';
import { buildSessionStartStdin } from './build-session-start-stdin.ts';

test('it builds the hook JSON with a session ID and a folder', () => {
  expect(JSON.parse(buildSessionStartStdin({ cwd: '/home/ada/src/kite' }))).toStrictEqual({
    session_id: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    cwd: '/home/ada/src/kite',
    source: 'startup',
    hook_event_name: 'SessionStart',
  });
});
