import { expect, test } from 'bun:test';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import type { Holds, Where } from '../types.ts';
import { canCover } from './can-cover.ts';

type Target = readonly [holds: Holds, where: Partial<Where>];

test.each<[string, Holds, Target, boolean]>([
  ['everywhere covers everywhere', 'everywhere', ['everywhere', { repo: null }], true],
  [
    'everywhere covers a session in no repo',
    'everywhere',
    ['session', { repo: null, sessionID: 's9' }],
    true,
  ],
  ['repo covers the same repo', 'repo', ['repo', { branch: 'main' }], true],
  ['repo covers a branch of its repo', 'repo', ['branch', { branch: 'main' }], true],
  ['repo covers a session in its repo', 'repo', ['session', { sessionID: 's9' }], true],
  ['repo skips everywhere', 'repo', ['everywhere', {}], false],
  ['repo skips another repo', 'repo', ['repo', { repo: 'github.com/acme/other' }], false],
  ['repo skips a session in no repo', 'repo', ['session', { repo: null, branch: null }], false],
  ['branch covers the same branch', 'branch', ['branch', { sessionID: 's9' }], true],
  ['branch covers a session on its branch', 'branch', ['session', { sessionID: 's9' }], true],
  ['branch skips another branch', 'branch', ['branch', { branch: 'main' }], false],
  ['branch skips a repo decision', 'branch', ['repo', {}], false],
  [
    'branch skips the same branch name in another repo',
    'branch',
    ['branch', { repo: 'github.com/acme/other' }],
    false,
  ],
  ['session covers the same session', 'session', ['session', {}], true],
  ['session skips another session', 'session', ['session', { sessionID: 's9' }], false],
  ['session skips a branch decision', 'session', ['branch', {}], false],
])('it says %s', (_label, replacerHolds, [targetHolds, targetWhere], covers) => {
  const replacer = { holds: replacerHolds, where: buildMockWhere() };
  const target = { holds: targetHolds, where: buildMockWhere(targetWhere) };

  expect(canCover(replacer, target)).toBe(covers);
});
