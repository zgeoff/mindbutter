import { expect, test } from 'bun:test';
import { parseRemoteURL } from './parse-remote-url.ts';

test.each([
  ['git@github.com:acme/kite.git', 'github.com/acme/kite'],
  ['https://github.com/acme/kite', 'github.com/acme/kite'],
  ['https://github.com/acme/kite.git', 'github.com/acme/kite'],
  ['https://github.com/acme/kite/', 'github.com/acme/kite'],
  ['https://ada:secret@GitHub.com:8443/acme/kite.git', 'github.com/acme/kite'],
  ['ssh://git@gitlab.example.com:2222/team/sub/kite.git', 'gitlab.example.com/team/sub/kite'],
  ['gitlab.example.com:team/kite.git', 'gitlab.example.com/team/kite'],
])('it turns %s into %s', (remote, repo) => {
  expect(parseRemoteURL(remote)).toBe(repo);
});

test.each(['', '/home/ada/src/kite', 'kite'])('it returns null for %p', (remote) => {
  expect(parseRemoteURL(remote)).toBeNull();
});
