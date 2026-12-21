import { expect, test } from 'bun:test';
import { isServeCommand } from './is-serve-command.ts';

test.each([
  [['serve'], true],
  [['--human', 'serve'], true],
  [['serve', '--help'], true],
  [['hook', 'session-start'], false],
  [['decisions', 'search', 'serve'], false],
  [[], false],
])('it reads %p as serve: %p', (argv, expected) => {
  expect(isServeCommand(argv)).toBe(expected);
});
