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

// The origin remote's host and path, or with no origin, the absolute path of the clone's git
// directory as git prints it, so every worktree of a clone shares one repo.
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

  return common.stdout;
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
