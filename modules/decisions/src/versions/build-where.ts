import type { Where, WorkspaceRead } from '../types.ts';

// Where a decision written from `sessionID` holds, from what the workspace read.
export function buildWhere(read: WorkspaceRead, sessionID: string): Where {
  if (read.kind === 'no-repo') {
    return { repo: null, branch: null, sessionID };
  }

  return { repo: read.repo, branch: read.branch, sessionID };
}
