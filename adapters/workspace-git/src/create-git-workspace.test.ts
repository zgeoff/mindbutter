import { expect, test } from 'bun:test';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { resolveWorkspaceContract } from '@mindbutter/decisions/test-utils/resolve-workspace-contract';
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

test("it reads the clone's git directory as the repo when there is no origin", async () => {
  const ctx = await setupTest();
  const read = await ctx.workspace.read(ctx.repo.path);

  expect(read).toStrictEqual({
    kind: 'repo',
    repo: join(realpathSync(ctx.repo.path), '.git'),
    branch: 'main',
  });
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
    repo: join(realpathSync(ctx.repo.path), '.git'),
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

test('it reads the branch name in full when a tag has the same name', async () => {
  const ctx = await setupTest();

  await runGit(ctx.repo.path, ctx.env, ['tag', 'main']);

  const read = await ctx.workspace.read(ctx.repo.path);

  expect(read).toMatchObject({ kind: 'repo', branch: 'main' });
});

test('it gives a clone with a separate git directory one repo for every worktree', async () => {
  const ctx = await setupTest();

  const folder = createTempDir('separate');
  const checkout = join(folder.path, 'checkout');
  const linked = join(folder.path, 'linked');

  await runGit(folder.path, ctx.env, ['init', '--quiet', '--separate-git-dir', 'meta', 'checkout']);
  await runGit(checkout, ctx.env, ['commit', '--quiet', '--allow-empty', '-m', 'first']);
  await runGit(checkout, ctx.env, ['worktree', 'add', '--quiet', '-b', 'side', linked]);

  const fromCheckout = await ctx.workspace.read(checkout);
  const fromLinked = await ctx.workspace.read(linked);

  expect(fromLinked).toMatchObject({ kind: 'repo', repo: realpathSync(join(folder.path, 'meta')) });

  expect(fromCheckout).toMatchObject({
    kind: 'repo',
    repo: realpathSync(join(folder.path, 'meta')),
  });
});

test.each(resolveWorkspaceContract())('#createGitWorkspace %s', async (_title, check) => {
  const ctx = await setupTest();

  await check({
    workspace: ctx.workspace,
    givenRepo: async (repo, branch) => {
      await runGit(ctx.repo.path, ctx.env, ['remote', 'add', 'origin', `https://${repo}.git`]);

      const checkout = branch === null ? ['--detach'] : ['-b', branch];

      await runGit(ctx.repo.path, ctx.env, ['checkout', '--quiet', ...checkout]);

      return ctx.repo.path;
    },
    givenNoRepo: () => Promise.resolve(createTempDir('plain').path),
  });
});
