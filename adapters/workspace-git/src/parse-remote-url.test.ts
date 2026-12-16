import { expect, test } from 'bun:test';
import { parseRemoteURL } from './parse-remote-url.ts';

test.each([
  ['git@github.com:acme/kite.git', 'github.com/acme/kite'],
  ['https://github.com/acme/kite', 'github.com/acme/kite'],
  ['https://github.com/acme/kite.git', 'github.com/acme/kite'],
  ['https://github.com/acme/kite/', 'github.com/acme/kite'],
  ['https://ada:secret@GitHub.com:8443/acme/kite.git', 'github.com/acme/kite'],
  ['ssh://git@gitlab.example.com:2222/team/sub/kite.git', 'gitlab.example.com/team/sub/kite'],
  ['https://GIT.example.org/boats/kite.git?mode=read', 'git.example.org/boats/kite'],
  ['https://git.example.org/boats/kite#readme', 'git.example.org/boats/kite'],
  ['gitlab.example.com:team/kite.git', 'gitlab.example.com/team/kite'],
])('it turns %s into %s', (remote, repo) => {
  expect(parseRemoteURL(remote)).toBe(repo);
});

test.each([
  '',
  '/home/ada/src/kite',
  'kite',
  'https://github.com/acme/kite\nevil',
  'https://github.com/acme/kite\n',
  'https://github.com/acme\t/kite',
  'git@github.com:acme/\u0000kite.git',
  'https://github.com/acme/ki\u007Fte',
])('it returns null for %p', (remote) => {
  expect(parseRemoteURL(remote)).toBeNull();
});
