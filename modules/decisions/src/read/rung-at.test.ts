import { expect, test } from 'bun:test';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import type { Holds, Where } from '../types.ts';
import { rungAt } from './rung-at.ts';

test.each<[string, Holds, Partial<Where>, Holds | null]>([
  [
    'everywhere anywhere',
    'everywhere',
    { repo: null, branch: null, sessionID: 'other' },
    'everywhere',
  ],
  ['repo in the same repo', 'repo', { branch: 'main', sessionID: 'other' }, 'repo'],
  ['repo in another repo', 'repo', { repo: 'github.com/acme/other' }, null],
  ['repo outside a repo', 'repo', { repo: null, branch: null }, null],
  ['branch on the same branch', 'branch', { sessionID: 'other' }, 'branch'],
  ['branch on another branch', 'branch', { branch: 'main' }, null],
  ['branch on a detached head', 'branch', { branch: null }, null],
  ['branch of the same name in another repo', 'branch', { repo: 'github.com/acme/other' }, null],
  ['session in the same session', 'session', { repo: null, branch: null }, 'session'],
  ['session in another session', 'session', { sessionID: 'other' }, null],
])('it places %s', (_label, holds, place, rung) => {
  expect(rungAt({ holds, where: buildMockWhere() }, buildMockWhere(place))).toBe(rung);
});
