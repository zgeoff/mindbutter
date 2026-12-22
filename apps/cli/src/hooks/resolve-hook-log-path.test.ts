import { expect, test } from 'bun:test';
import { resolveHookLogPath } from './resolve-hook-log-path.ts';

test.each([
  [
    'XDG_STATE_HOME',
    { XDG_STATE_HOME: '/var/ada/state', HOME: '/home/ada' },
    '/var/ada/state/mindbutter/hook.log',
  ],
  ['HOME alone', { HOME: '/home/ada' }, '/home/ada/.local/state/mindbutter/hook.log'],
  [
    'HOME when XDG_STATE_HOME is empty',
    { XDG_STATE_HOME: '', HOME: '/home/ada' },
    '/home/ada/.local/state/mindbutter/hook.log',
  ],
  ['a relative XDG_STATE_HOME', { XDG_STATE_HOME: 'state', HOME: '/home/ada' }, null],
  ['a relative HOME', { HOME: 'ada' }, null],
  ['neither', {}, null],
])('it resolves the log path from %s', (_name, env, expected) => {
  expect(resolveHookLogPath(env)).toBe(expected);
});
