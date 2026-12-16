import { basename, dirname } from 'node:path';
import type { Workspace, WorkspaceRead } from '@mindbutter/decisions';
import { parseRemoteURL } from './parse-remote-url.ts';
import { runGit } from './run-git.ts';

// The Workspace port on the git binary.
export function createGitWorkspace(): Workspace {
  return { read: (cwd) => readWorkspace(cwd) };
}

async function readWorkspace(cwd: string): Promise<WorkspaceRead> {
  const inside = await runGit(cwd, ['rev-parse', '--is-inside-work-tree']);

  if (inside.exitCode !== 0 && inside.stderr.includes('not a git repository')) {
    return { kind: 'no-repo' };
  }

  if (inside.exitCode !== 0) {
    throw new Error(`git failed in ${cwd}: ${inside.stderr}`);
  }

  if (inside.stdout !== 'true') {
    return { kind: 'no-repo' };
  }

  const repo = await readRepo(cwd);
  const branch = await readBranch(cwd);

  return { kind: 'repo', repo, branch };
}

// The origin remote's host and path, or the main worktree's absolute path when there is no origin,
// so every worktree of a clone shares one repo. A git directory not named `.git`, as with
// `--separate-git-dir`, stands for its clone, as the one path every worktree can find.
async function readRepo(cwd: string): Promise<string> {
  const origin = await runGit(cwd, ['remote', 'get-url', 'origin']);

  if (origin.exitCode === 0) {
    const parsed = parseRemoteURL(origin.stdout);

    if (parsed !== null) {
      return parsed;
    }
  }

  const common = await runGit(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']);

  if (common.exitCode !== 0) {
    throw new Error(`git failed in ${cwd}: ${common.stderr}`);
  }

  return basename(common.stdout) === '.git' ? dirname(common.stdout) : common.stdout;
}

async function readBranch(cwd: string): Promise<string | null> {
  const head = await runGit(cwd, ['symbolic-ref', '-q', 'HEAD']);

  if (head.exitCode === 0) {
    // The full ref, because `--short` gives `heads/main` when a tag is also named `main`.
    return head.stdout.replace(/^refs\/heads\//u, '');
  }

  if (head.exitCode === 1) {
    return null;
  }

  throw new Error(`git failed in ${cwd}: ${head.stderr}`);
}
