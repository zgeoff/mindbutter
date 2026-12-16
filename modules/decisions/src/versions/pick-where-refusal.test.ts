import { expect, test } from 'bun:test';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import type { Holds, Refusal, Where } from '../types.ts';
import { pickWhereRefusal } from './pick-where-refusal.ts';

test.each<[string, Holds, Partial<Where>, Refusal | null]>([
  ['repo outside a repo', 'repo', { repo: null, branch: null }, { kind: 'no-repo', cwd: '/tmp' }],
  [
    'branch outside a repo',
    'branch',
    { repo: null, branch: null },
    { kind: 'no-repo', cwd: '/tmp' },
  ],
  ['branch on a detached head', 'branch', { branch: null }, { kind: 'no-branch', cwd: '/tmp' }],
  ['repo on a detached head', 'repo', { branch: null }, null],
  ['session outside a repo', 'session', { repo: null, branch: null }, null],
  ['everywhere outside a repo', 'everywhere', { repo: null, branch: null }, null],
  ['branch on a branch', 'branch', {}, null],
])('it checks %s', (_label, holds, where, refusal) => {
  expect(pickWhereRefusal(holds, buildMockWhere(where), '/tmp')).toStrictEqual(refusal);
});
