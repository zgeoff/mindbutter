import type { Workspace, WorkspaceRead } from '../types.ts';

// A workspace that answers from a map of folder to read, and says 'no-repo' for any other folder.
export function buildStubWorkspace(reads: Readonly<Record<string, WorkspaceRead>>): Workspace {
  return {
    read: (cwd) => Promise.resolve(reads[cwd] ?? { kind: 'no-repo' }),
  };
}
