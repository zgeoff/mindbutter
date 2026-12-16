import { expect } from 'bun:test';
import type { Workspace } from '../types.ts';

// What a Workspace adapter's test supplies: the adapter, and a way to make a folder that reads as a
// given place.
export interface WorkspaceHarness {
  readonly workspace: Workspace;

  // A folder inside a repo with this name, on this branch; a null branch is a detached HEAD.
  readonly givenRepo: (repo: string, branch: string | null) => Promise<string>;

  // A folder that is in no repo.
  readonly givenNoRepo: () => Promise<string>;
}

type ContractCase = readonly [title: string, check: (harness: WorkspaceHarness) => Promise<void>];

// The checks that every Workspace adapter passes, the stub and workspace-git alike.
export function resolveWorkspaceContract(): ContractCase[] {
  return [
    [
      'reads the repo and the branch of a folder in a repo',
      async (harness) => {
        const cwd = await harness.givenRepo('github.com/acme/kite', 'retry-queue');
        const read = await harness.workspace.read(cwd);

        expect(read).toStrictEqual({
          kind: 'repo',
          repo: 'github.com/acme/kite',
          branch: 'retry-queue',
        });
      },
    ],
    [
      'reads a null branch on a detached HEAD',
      async (harness) => {
        const cwd = await harness.givenRepo('github.com/acme/kite', null);
        const read = await harness.workspace.read(cwd);

        expect(read).toStrictEqual({ kind: 'repo', repo: 'github.com/acme/kite', branch: null });
      },
    ],
    [
      'reads no-repo for a folder outside any repo',
      async (harness) => {
        const cwd = await harness.givenNoRepo();
        const read = await harness.workspace.read(cwd);

        expect(read).toStrictEqual({ kind: 'no-repo' });
      },
    ],
  ];
}
