import type { Place, Where, Workspace } from '@mindbutter/decisions';

// Reads where the caller runs: the repo and branch of its folder, with the session it gave.
export async function readWhere(workspace: Workspace, place: Place): Promise<Where> {
  const read = await workspace.read(place.cwd);

  if (read.kind === 'no-repo') {
    return { repo: null, branch: null, sessionID: place.sessionID };
  }

  return { repo: read.repo, branch: read.branch, sessionID: place.sessionID };
}
