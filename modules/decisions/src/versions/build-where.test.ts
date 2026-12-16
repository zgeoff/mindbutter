import { expect, test } from 'bun:test';
import { buildWhere } from './build-where.ts';

test('it takes the repo and branch of a repo read', () => {
  const where = buildWhere({ kind: 'repo', repo: 'github.com/acme/kite', branch: 'main' }, 's1');

  expect(where).toStrictEqual({ repo: 'github.com/acme/kite', branch: 'main', sessionID: 's1' });
});

test('it leaves the repo and branch empty outside a repo', () => {
  expect(buildWhere({ kind: 'no-repo' }, 's1')).toStrictEqual({
    repo: null,
    branch: null,
    sessionID: 's1',
  });
});
