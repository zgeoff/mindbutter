import { expect, test } from 'bun:test';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { createGitRepo, readGitEnv, runGit } from '@zgeoff/testing/git';
import { createGitWorkspace } from './create-git-workspace.ts';

async function setupTest() {
  const env = readGitEnv(createTempDir('git-home').path);

  const repo = await createGitRepo(env, [
    { message: 'first', files: { 'README.md': 'kite\n', 'src/index.ts': '' } },
  ]);

  return { env, repo, workspace: createGitWorkspace() };
}

test('it reads the origin remote as the repo, and the branch', async () => {
  const ctx = await setupTest();

  await runGit(ctx.repo.path, ctx.env, ['remote', 'add', 'origin', 'git@github.com:acme/kite.git']);

  const read = await ctx.workspace.read(ctx.repo.path);

  expect(read).toStrictEqual({ kind: 'repo', repo: 'github.com/acme/kite', branch: 'main' });
});

test('it reads a folder inside the repo', async () => {
  const ctx = await setupTest();

  await runGit(ctx.repo.path, ctx.env, ['remote', 'add', 'origin', 'https://github.com/acme/kite']);

  const read = await ctx.workspace.read(join(ctx.repo.path, 'src'));

  expect(read).toStrictEqual({ kind: 'repo', repo: 'github.com/acme/kite', branch: 'main' });
});

test('it reads the main worktree path as the repo when there is no origin', async () => {
  const ctx = await setupTest();
  const read = await ctx.workspace.read(ctx.repo.path);

  expect(read).toStrictEqual({ kind: 'repo', repo: realpathSync(ctx.repo.path), branch: 'main' });
});

test('it gives every worktree of a clone the same repo, with its own branch', async () => {
  const ctx = await setupTest();

  const linked = createTempDir('linked');

  await runGit(ctx.repo.path, ctx.env, [
    'worktree',
    'add',
    '-b',
    'retry-queue',
    join(linked.path, 'wt'),
  ]);

  const read = await ctx.workspace.read(join(linked.path, 'wt'));

  expect(read).toStrictEqual({
    kind: 'repo',
    repo: realpathSync(ctx.repo.path),
    branch: 'retry-queue',
  });
});

test('it reads a null branch on a detached head', async () => {
  const ctx = await setupTest();

  await runGit(ctx.repo.path, ctx.env, ['checkout', '--quiet', '--detach']);

  const read = await ctx.workspace.read(ctx.repo.path);

  expect(read).toMatchObject({ kind: 'repo', branch: null });
});

test('it reads no-repo for a folder outside any repo', async () => {
  const ctx = await setupTest();

  const folder = createTempDir('plain');

  const read = await ctx.workspace.read(folder.path);

  expect(read).toStrictEqual({ kind: 'no-repo' });
});

test('it throws when git itself fails, such as for a folder that is gone', async () => {
  const ctx = await setupTest();

  expect(ctx.workspace.read('/no/such/folder')).rejects.toThrow();
});
