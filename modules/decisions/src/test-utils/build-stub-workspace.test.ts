import { test } from 'bun:test';
import type { WorkspaceRead } from '../types.ts';
import { buildStubWorkspace } from './build-stub-workspace.ts';
import { resolveWorkspaceContract } from './resolve-workspace-contract.ts';

function setupTest() {
  const reads: Record<string, WorkspaceRead> = {};

  return {
    workspace: buildStubWorkspace(reads),
    givenRepo: (repo: string, branch: string | null) => {
      const cwd = `/home/ada/src/repo-${Object.keys(reads).length}`;

      reads[cwd] = { kind: 'repo', repo, branch };

      return Promise.resolve(cwd);
    },
    givenNoRepo: () => Promise.resolve('/tmp/notes'),
  };
}

test.each(resolveWorkspaceContract())('#buildStubWorkspace %s', async (_title, check) => {
  await check(setupTest());
});
