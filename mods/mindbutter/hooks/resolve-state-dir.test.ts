import { expect, test } from 'bun:test';
import { resolveStateDir } from './resolve-state-dir.ts';

test.each([
  ['/state', '/home/sam', '/state/mindbutter/sessions'],
  [undefined, '/home/sam', '/home/sam/.local/state/mindbutter/sessions'],
  ['', '/home/sam', '/home/sam/.local/state/mindbutter/sessions'],
  [undefined, undefined, null],
  [undefined, '', null],
])('#resolveStateDir resolves %p and %p', (xdgStateHome, home, expected) => {
  expect(resolveStateDir(xdgStateHome, home)).toBe(expected);
});
