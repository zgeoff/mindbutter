import { expect, test } from 'bun:test';
import { buildStubWorkspace } from './build-stub-workspace.ts';

test('it answers a listed folder with its read', async () => {
  const workspace = buildStubWorkspace({
    '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'main' },
  });

  const read = await workspace.read('/home/ada/src/kite');

  expect(read).toStrictEqual({
    kind: 'repo',
    repo: 'github.com/acme/kite',
    branch: 'main',
  });
});

test('it answers an unlisted folder with no-repo', async () => {
  const workspace = buildStubWorkspace({});

  const read = await workspace.read('/tmp/notes');

  expect(read).toStrictEqual({ kind: 'no-repo' });
});
