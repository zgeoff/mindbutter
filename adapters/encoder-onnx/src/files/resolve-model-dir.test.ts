import { expect, test } from 'bun:test';
import { resolveModelDir } from './resolve-model-dir.ts';

test.each([
  [
    'the folder the environment names',
    { MINDBUTTER_MODEL_DIR: '/models', XDG_DATA_HOME: '/data', HOME: '/home/ada' },
    '/models',
  ],
  [
    'a folder under XDG_DATA_HOME',
    { XDG_DATA_HOME: '/data', HOME: '/home/ada' },
    '/data/mindbutter/models/mdbr-leaf-ir',
  ],
  [
    'a folder under the home folder',
    { HOME: '/home/ada' },
    '/home/ada/.local/share/mindbutter/models/mdbr-leaf-ir',
  ],
  ['no folder when the environment names none', {}, null],
  [
    'no folder when each variable is empty',
    { MINDBUTTER_MODEL_DIR: '', XDG_DATA_HOME: '', HOME: '' },
    null,
  ],
])('it resolves %s', (_label, env, expected) => {
  expect(resolveModelDir(env)).toBe(expected);
});
