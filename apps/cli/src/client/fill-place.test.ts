import { expect, test } from 'bun:test';
import { fillPlace } from './fill-place.ts';

test('it adds cwd and sessionID to a record input that leaves them out', () => {
  const input = fillPlace(
    ['decisions', 'record'],
    { title: 'T' },
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
  );

  expect(input).toStrictEqual({ cwd: '/home/ada/src/kite', sessionID: 's1', title: 'T' });
});

test('it keeps the cwd and sessionID that the input gives', () => {
  const input = fillPlace(
    ['decisions', 'search'],
    { query: 'q', cwd: '/elsewhere', sessionID: 's9' },
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
  );

  expect(input).toStrictEqual({ query: 'q', cwd: '/elsewhere', sessionID: 's9' });
});

test('it adds no sessionID when the environment has none', () => {
  const input = fillPlace(
    ['decisions', 'index'],
    {},
    { cwd: '/home/ada/src/kite', sessionID: undefined },
  );

  expect(input).toStrictEqual({ cwd: '/home/ada/src/kite' });
});

test.each([['list'], ['get'], ['attachSource']])('it leaves the input of %s alone', (verb) => {
  const input = fillPlace(
    ['decisions', verb],
    { holds: 'repo' },
    { cwd: '/home/ada/src/kite', sessionID: 's1' },
  );

  expect(input).toStrictEqual({ holds: 'repo' });
});

test.each([['list'], ['check'], ['delivered'], ['sessionStarted']])(
  'it leaves the input of pushes.%s alone, so pushes.list lists every session',
  (verb) => {
    const input = fillPlace(
      ['pushes', verb],
      { matchedOnly: true },
      { cwd: '/home/ada/src/kite', sessionID: 's1' },
    );

    expect(input).toStrictEqual({ matchedOnly: true });
  },
);
