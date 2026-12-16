import type { Workspace, WorkspaceRead } from '@mindbutter/decisions';
import { parseRemoteURL } from './parse-remote-url.ts';
import { runGit } from './run-git.ts';
import type { GitDeps, GitResult } from './run-git.ts';

// The Workspace port on the git binary.
export function createGitWorkspace(deps: GitDeps): Workspace {
  return { read: (cwd) => readWorkspace(deps, cwd) };
}

async function readWorkspace(deps: GitDeps, cwd: string): Promise<WorkspaceRead> {
  const insideArgs = ['rev-parse', '--is-inside-work-tree'];

  const inside = await runGit(deps, cwd, insideArgs);

  if (inside.exitCode !== 0 && inside.stderr.includes('not a git repository')) {
    return { kind: 'no-repo' };
  }

  if (inside.exitCode !== 0) {
    throw logGitFailure(deps, cwd, insideArgs, inside);
  }

  if (inside.stdout !== 'true') {
    return { kind: 'no-repo' };
  }

  const repo = await readRepo(deps, cwd);
  const branch = await readBranch(deps, cwd);

  return { kind: 'repo', repo, branch };
}

// Logs a git call that failed, and returns the error to throw.
function logGitFailure(
  deps: GitDeps,
  cwd: string,
  args: readonly string[],
  result: GitResult,
): Error {
  deps.logger.warn('git {args} in {cwd} failed with exit code {exitCode}: {stderr}', {
    args,
    cwd,
    exitCode: result.exitCode,
    stderr: result.stderr,
  });

  return new Error(`git failed in ${cwd}: ${result.stderr}`);
}

// The origin remote's host and path, or with no origin, the absolute path of the clone's git
// directory as git prints it, so every worktree of a clone shares one repo.
async function readRepo(deps: GitDeps, cwd: string): Promise<string> {
  const origin = await runGit(deps, cwd, ['remote', 'get-url', 'origin']);

  if (origin.exitCode === 0) {
    const parsed = parseRemoteURL(origin.stdout);

    if (parsed !== null) {
      return parsed;
    }
  }

  const commonArgs = ['rev-parse', '--path-format=absolute', '--git-common-dir'];

  const common = await runGit(deps, cwd, commonArgs);

  if (common.exitCode !== 0) {
    throw logGitFailure(deps, cwd, commonArgs, common);
  }

  return common.stdout;
}

async function readBranch(deps: GitDeps, cwd: string): Promise<string | null> {
  const headArgs = ['symbolic-ref', '-q', 'HEAD'];

  const head = await runGit(deps, cwd, headArgs);

  if (head.exitCode === 0) {
    // The full ref, because `--short` gives `heads/main` when a tag is also named `main`.
    return head.stdout.replace(/^refs\/heads\//u, '');
  }

  if (head.exitCode === 1) {
    return null;
  }

  throw logGitFailure(deps, cwd, headArgs, head);
}
