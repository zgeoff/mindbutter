import { expect, onTestFinished, test } from 'bun:test';
import { realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { configureSync, getLogger, resetSync } from '@logtape/logtape';
import type { LogRecord } from '@logtape/logtape';
import { resolveWorkspaceContract } from '@mindbutter/decisions/test-utils/resolve-workspace-contract';
import { createFakeClock } from '@zgeoff/testing/clock';
import { createTempDir } from '@zgeoff/testing/fs';
import { createGitRepo, readGitEnv, runGit } from '@zgeoff/testing/git';
import { createGitWorkspace } from './create-git-workspace.ts';

async function setupTest() {
  const env = readGitEnv(createTempDir('git-home').path);

  const repo = await createGitRepo(env, [
    { message: 'first', files: { 'README.md': 'kite\n', 'src/index.ts': '' } },
  ]);

  const records: LogRecord[] = [];

  configureSync({
    reset: true,
    sinks: {
      records: (record) => {
        records.push(record);
      },
    },
    loggers: [
      { category: 'mindbutter', sinks: ['records'], lowestLevel: 'debug' },
      { category: ['logtape', 'meta'], sinks: [] },
    ],
  });

  onTestFinished(() => {
    resetSync();
  });

  const clock = createFakeClock({ startMs: 1_780_000_000_000 });
  const logger = getLogger(['mindbutter', 'workspace']);

  return { env, repo, clock, records, workspace: createGitWorkspace({ logger, clock }) };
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

  await expect(ctx.workspace.read('/no/such/folder')).rejects.toThrow();
});

test('it logs a git call that could not start', async () => {
  const ctx = await setupTest();

  await expect(ctx.workspace.read('/no/such/folder')).toReject();

  expect(ctx.records.map((record) => [record.level, record.properties])).toMatchObject([
    ['warning', { args: ['rev-parse', '--is-inside-work-tree'], cwd: '/no/such/folder' }],
  ]);
});

test('it logs a git call that fails, with its args and exit code', async () => {
  const ctx = await setupTest();

  writeFileSync(join(ctx.repo.path, '.git', 'config'), '[broken\n');

  const read = ctx.workspace.read(ctx.repo.path);

  await expect(read).toReject();

  expect(ctx.records.map((record) => [record.level, record.properties])).toMatchObject([
    ['warning', { args: ['rev-parse', '--is-inside-work-tree'], exitCode: 128 }],
  ]);
});

test('it logs a git call slower than 1 second', async () => {
  const ctx = await setupTest();

  await runGit(ctx.repo.path, ctx.env, ['remote', 'add', 'origin', 'https://github.com/acme/kite']);

  const read = ctx.workspace.read(ctx.repo.path);

  ctx.clock.advance(1500);

  await read;

  expect(ctx.records.map((record) => [record.level, record.properties])).toStrictEqual([
    [
      'warning',
      { args: ['rev-parse', '--is-inside-work-tree'], cwd: ctx.repo.path, durationMs: 1500 },
    ],
  ]);
});

test('it logs nothing for a read whose git calls are quick and succeed', async () => {
  const ctx = await setupTest();

  await runGit(ctx.repo.path, ctx.env, ['remote', 'add', 'origin', 'https://github.com/acme/kite']);

  await ctx.workspace.read(ctx.repo.path);

  expect(ctx.records).toBeEmpty();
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
