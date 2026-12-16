import { expect, test } from 'bun:test';
import { parseDaemonPort } from './parse-daemon-port.ts';

test('it defaults to 4917', () => {
  expect(parseDaemonPort({})).toStrictEqual({ kind: 'port', port: 4917 });
});

test('it reads MINDBUTTER_PORT', () => {
  expect(parseDaemonPort({ MINDBUTTER_PORT: '5001' })).toStrictEqual({ kind: 'port', port: 5001 });
});

test.each([['soon'], ['0'], ['70000'], ['4917.5']])('it refuses the port %s', (port) => {
  expect(parseDaemonPort({ MINDBUTTER_PORT: port })).toMatchObject({ kind: 'refused' });
});
